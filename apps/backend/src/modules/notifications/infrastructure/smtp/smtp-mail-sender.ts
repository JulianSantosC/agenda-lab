import { Injectable, Logger } from "@nestjs/common";
import { createTransport, type Transporter } from "nodemailer";
import { MailSender, type OutgoingEmail } from "../../domain/ports/mail-sender.port";

interface MailConfig {
  from: string;
  transporter: Transporter;
  logOnly: boolean;
}

// The configuration is read on first use so the API process can start without SMTP
// settings; only the worker actually sends email.
@Injectable()
export class SmtpMailSender extends MailSender {
  private readonly logger = new Logger(SmtpMailSender.name);
  private config?: MailConfig;

  fromAddress(): string {
    return this.getConfig().from;
  }

  async send(email: OutgoingEmail): Promise<void> {
    const { from, transporter, logOnly } = this.getConfig();
    await transporter.sendMail({
      from: { name: "AgendaLab", address: from },
      to: { name: email.to.name, address: email.to.address },
      subject: email.subject,
      text: email.text,
      html: email.html,
      icalEvent: email.calendar && { method: email.calendar.method, filename: "reserva.ics", content: email.calendar.content },
    });
    if (logOnly) this.logger.log(`SMTP is not configured; email not delivered ("${email.subject}").`);
  }

  private getConfig(): MailConfig {
    if (this.config) return this.config;

    const host = process.env.SMTP_HOST;
    const production = process.env.NODE_ENV === "production";
    if (!host) {
      if (production) throw new Error("Set SMTP_HOST and MAIL_FROM to send email.");
      // Development fallback: build the message but do not deliver it.
      this.config = {
        from: process.env.MAIL_FROM ?? "no-reply@agendalab.local",
        transporter: createTransport({ jsonTransport: true }),
        logOnly: true,
      };
      return this.config;
    }

    const from = process.env.MAIL_FROM;
    if (!from) throw new Error("Set MAIL_FROM to the sender address.");
    const port = Number(process.env.SMTP_PORT ?? 587);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("SMTP_PORT must be a port between 1 and 65535.");
    }
    const user = process.env.SMTP_USER;
    this.config = {
      from,
      logOnly: false,
      transporter: createTransport({
        host,
        port,
        secure: process.env.SMTP_SECURE === "true",
        auth: user ? { user, pass: process.env.SMTP_PASSWORD ?? "" } : undefined,
        connectionTimeout: 10_000,
        socketTimeout: 20_000,
      }),
    };
    return this.config;
  }
}