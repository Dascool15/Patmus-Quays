export interface SlackField {
  label: string;
  value: string;
}

export async function sendSlackAlert({
  title,
  emoji = ":bell:",
  fields = [],
  footer,
}: {
  title: string;
  emoji?: string;
  fields?: SlackField[];
  footer?: string;
}): Promise<void> {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;
  if (!webhookUrl) return;

  const lines = [
    `${emoji} *${title}*`,
    ...fields.map((f) => `• *${f.label}:* ${f.value}`),
    ...(footer ? [`_${footer}_`] : []),
  ];

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: lines.join("\n") }),
    });
    if (!res.ok) {
      console.error("Slack webhook non-200:", res.status);
    }
  } catch (err) {
    console.error("Slack webhook error:", err);
  }
}
