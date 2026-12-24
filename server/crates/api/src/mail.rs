use std::time::Duration;

use anyhow::Context;
use lettre::{
    Address, AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor, message::Mailbox,
};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum MailError {
    /// Địa chỉ hoặc nội dung bị từ chối hẳn; gửi lại cũng vô ích.
    #[error("bị từ chối: {0}")]
    Rejected(&'static str),
    #[error("lỗi tạm thời: {0}")]
    Temporary(&'static str),
}

#[derive(Clone)]
pub enum Mailer {
    Smtp {
        transport: Box<AsyncSmtpTransport<Tokio1Executor>>,
        from: Box<Mailbox>,
    },
    /// Giữ thư trong bộ nhớ để test đọc lại.
    #[cfg(test)]
    Memory(std::sync::Arc<MemoryMailbox>),
}

#[cfg(test)]
#[derive(Default)]
pub struct MemoryMailbox {
    /// Địa chỉ nhận và nội dung.
    pub sent: std::sync::Mutex<Vec<(String, String)>>,
    pub is_down: std::sync::atomic::AtomicBool,
}

impl Mailer {
    pub fn smtp(url: &str, from: &str) -> anyhow::Result<Self> {
        Ok(Self::Smtp {
            transport: Box::new(
                AsyncSmtpTransport::<Tokio1Executor>::from_url(url)
                    .context("SMTP_URL không hợp lệ")?
                    .timeout(Some(Duration::from_secs(15)))
                    .build(),
            ),
            from: Box::new(from.parse().context("MAIL_FROM không hợp lệ")?),
        })
    }

    /// Lỗi trả về chỉ nêu loại, vì câu trả lời của SMTP có thể chứa địa chỉ người nhận.
    pub async fn deliver(&self, to: &str, subject: &str, body: String) -> Result<(), MailError> {
        match self {
            Self::Smtp { transport, from } => {
                // Đọc thành địa chỉ trần, không phải "tên <địa chỉ>".
                let to: Address =
                    to.parse().map_err(|_| MailError::Rejected("địa chỉ không hợp lệ"))?;
                let message = Message::builder()
                    .from(Mailbox::clone(from))
                    .to(Mailbox::new(None, to))
                    .subject(subject)
                    .body(body)
                    .map_err(|_| MailError::Rejected("không dựng được thư"))?;
                transport.send(message).await.map(drop).map_err(|error| {
                    if error.is_permanent() {
                        MailError::Rejected("máy chủ SMTP từ chối")
                    } else if error.is_timeout() {
                        MailError::Temporary("máy chủ SMTP quá thời gian")
                    } else {
                        MailError::Temporary("máy chủ SMTP không nhận thư")
                    }
                })
            }
            #[cfg(test)]
            Self::Memory(mailbox) => {
                if mailbox.is_down.load(std::sync::atomic::Ordering::SeqCst) {
                    return Err(MailError::Temporary("test"));
                }
                mailbox.sent.lock().unwrap().push((to.to_owned(), format!("{subject}\n{body}")));
                Ok(())
            }
        }
    }

    /// Gửi nền: thời gian phản hồi không được tiết lộ email có tồn tại hay không.
    /// Thư thất lạc thì người dùng bấm gửi lại.
    pub fn send(&self, to: &str, subject: &'static str, body: String) {
        let (mailer, to) = (self.clone(), to.to_owned());
        tokio::spawn(async move {
            if let Err(error) = mailer.deliver(&to, subject, body).await {
                tracing::error!(%error, "gửi email thất bại");
            }
        });
    }
}
