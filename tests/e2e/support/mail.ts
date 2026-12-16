import { MAILPIT_URL } from "./env";

type MailSummary = { ID: string; Created: string };

async function searchMail(email: string): Promise<MailSummary[]> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
  if (!response.ok) {
    throw new Error(`mail catcher search failed: ${response.status}`);
  }
  const body: { messages: MailSummary[] } = await response.json();
  return body.messages;
}

export async function signInLinkFor(email: string, sentAfter: Date): Promise<string> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const fresh = (await searchMail(email)).filter((message) => new Date(message.Created) >= sentAfter);
    const latest = fresh[0];
    if (latest !== undefined) {
      const response = await fetch(`${MAILPIT_URL}/api/v1/message/${latest.ID}`);
      const message: { HTML: string } = await response.json();
      const match = /href="([^"]+)"/.exec(message.HTML);
      if (match?.[1] === undefined) {
        throw new Error(`no link in the sign-in email for ${email}`);
      }
      return match[1].replaceAll("&amp;", "&");
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`no sign-in email arrived for ${email}`);
}
