use anyhow::Context;
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor, message::Mailbox};

#[derive(Clone)]
pub enum Mailer {
    Smtp {
        transport: Box<AsyncSmtpTransport<Tokio1Executor>>,
        from: Box<Mailbox>,
    },
    /// Giữ thư trong bộ nhớ để test đọc lại mã.
    #[cfg(test)]
    Memory(std::sync::Arc<std::sync::Mutex<Vec<(String, String)>>>),
}

impl Mailer {
    pub fn smtp(url: &str, from: &str) -> anyhow::Result<Self> {
        Ok(Self::Smtp {
            transport: Box::new(
                AsyncSmtpTransport::<Tokio1Executor>::from_url(url)
                    .context("SMTP_URL không hợp lệ")?
                    .build(),
            ),
            from: Box::new(from.parse().context("MAIL_FROM không hợp lệ")?),
        })
    }

    /// Gửi nền: thời gian phản hồi không được tiết lộ email có tồn tại hay không.
    /// Thư thất lạc thì người dùng bấm gửi lại.
    pub fn send(&self, to: &str, subject: &str, body: String) {
        match self {
            Self::Smtp { transport, from } => {
                let message = to.parse().map_err(anyhow::Error::from).and_then(|to| {
                    Ok(Message::builder()
                        .from(Mailbox::clone(from))
                        .to(to)
                        .subject(subject)
                        .body(body)?)
                });
                let transport = transport.clone();
                tokio::spawn(async move {
                    let result = match message {
                        Ok(message) => transport.send(message).await.map(drop).map_err(Into::into),
                        Err(error) => Err(error),
                    };
                    if let Err(error) = result {
                        tracing::error!(%error, "gửi email thất bại");
                    }
                });
            }
            #[cfg(test)]
            Self::Memory(sent) => sent.lock().unwrap().push((to.to_owned(), body)),
        }
    }
}
