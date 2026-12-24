//! Tìm kèo khớp với các theo dõi và báo cho chủ của chúng, do worker gọi.
//!
//! Mỗi lượt xét lại toàn bộ thay vì nghe sự kiện, nên kèo mới, kèo được sửa, kèo mở lại chỗ và theo dõi
//! mới bật đều đi cùng một đường. Bảng `watch_deliveries` bảo đảm không báo trùng.

use std::collections::HashSet;

use uuid::Uuid;

use crate::{
    emails::{self, OptOut},
    http::AppState,
    notifications,
};

/// Theo dõi mới ở khu đông kèo không được dội cả trăm thông báo trong một lượt.
const MAX_PER_ROUND: i64 = 50;

pub async fn notify_watchers(state: &AppState) -> anyhow::Result<()> {
    let watchers =
        sqlx::query_scalar!(r#"SELECT DISTINCT user_id AS "user_id!" FROM watch_matches(NULL)"#)
            .fetch_all(&state.db)
            .await?;
    for user in watchers {
        if let Err(error) = notify(state, user).await {
            tracing::error!(?error, user_id = %user, "không báo được kèo khớp");
        }
    }
    Ok(())
}

async fn notify(state: &AppState, user: Uuid) -> Result<(), sqlx::Error> {
    let mut tx = state.db.begin().await?;
    // Tạm dừng hoặc xóa phải đợi khóa này, nên sau khi chúng xong thì không còn thông báo nào tới nữa.
    sqlx::query!("SELECT id FROM watches WHERE user_id = $1 ORDER BY id FOR SHARE", user)
        .fetch_all(&mut *tx)
        .await?;
    let matches = sqlx::query!(
        r#"SELECT l.id, l.title, l.starts_at, s.name AS sport_name,
                  m.wants_email AS "wants_email!", m.meters AS "meters!"
           FROM watch_matches($1) m
           JOIN listings l ON l.id = m.listing_id
           JOIN sport_formats f ON f.code = l.format_code
           JOIN sports s ON s.code = f.sport_code
           ORDER BY l.starts_at, l.id LIMIT $2"#,
        user,
        MAX_PER_ROUND,
    )
    .fetch_all(&mut *tx)
    .await?;
    let ids: Vec<Uuid> = matches.iter().map(|found| found.id).collect();
    // Tiến trình khác vừa báo rồi thì dòng đó không được trả về.
    let fresh: HashSet<Uuid> = sqlx::query_scalar!(
        "INSERT INTO watch_deliveries (user_id, listing_id)
         SELECT $1, id FROM unnest($2::uuid[]) id ORDER BY id
         ON CONFLICT DO NOTHING RETURNING listing_id",
        user,
        &ids,
    )
    .fetch_all(&mut *tx)
    .await?
    .into_iter()
    .collect();

    let mut digest = Vec::new();
    for found in matches.into_iter().filter(|found| fresh.contains(&found.id)) {
        let text = notifications::watch_match(
            &found.sport_name,
            &found.title,
            found.starts_at,
            found.meters,
        );
        notifications::insert(&mut tx, &[user], &text, found.id).await?;
        if found.wants_email {
            let url = notifications::listing_url(state, found.id);
            digest.push(format!("{}\n{url}", text.body));
        }
    }
    if !digest.is_empty() {
        let email = emails::Draft {
            subject: "Có kèo hợp với bạn",
            body: digest.join("\n\n"),
            opt_out: OptOut::Watch,
            listing_id: None,
            only_while: None,
            expires_at: None,
        };
        emails::enqueue(&mut tx, &[user], email).await?;
    }
    tx.commit().await
}
