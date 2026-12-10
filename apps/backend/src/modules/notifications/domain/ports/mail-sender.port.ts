export interface OutgoingEmail {
  to: { address: string; name: string };
  subject: string;
  text: string;
  html: string;
  calendar?: { method: "REQUEST" | "CANCEL"; content: string };
}

export abstract class MailSender {
  abstract fromAddress(): string;
  abstract send(email: OutgoingEmail): Promise<void>;
}