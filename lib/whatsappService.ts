import { writeAppLog } from './geminiService';

export interface WhatsAppApiRequest {
  action?: 'verify' | 'send';
  provider?: string;
  phoneNumberId?: string;
  wabaId?: string;
  accessToken?: string;
  toPhone?: string;
  message?: string;
}

function normalizeWhatsAppRecipient(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('03') && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  if (digits.startsWith('3') && digits.length === 10) {
    return `92${digits}`;
  }
  return digits;
}

export async function handleWhatsAppCloudAction(input: WhatsAppApiRequest) {
  const {
    action = 'verify',
    provider = 'Meta WhatsApp Business API',
    phoneNumberId = '',
    accessToken = '',
    toPhone = '',
    message = '',
  } = input;

  if (provider !== 'Meta WhatsApp Business API') {
    writeAppLog('INFO', 'whatsapp.provider_saved', { provider, action });
    return {
      ok: true,
      mode: 'saved',
      message: `${provider} configuration validated.`,
    };
  }

  const cleanPhoneId = phoneNumberId.trim();
  const cleanToken = accessToken.trim();

  if (!cleanPhoneId || !cleanToken) {
    const err = new Error('Phone Number ID and Access Token are required for Meta Cloud API.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  if (action === 'verify') {
    const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(
      cleanPhoneId
    )}?fields=display_phone_number,verified_name`;
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cleanToken}`,
      },
    });
    const data = (await resp.json().catch(() => ({}))) as {
      display_phone_number?: string;
      verified_name?: string;
      error?: { message?: string };
    };
    if (!resp.ok) {
      const msg =
        data?.error?.message || `Meta WhatsApp API verification failed (HTTP ${resp.status}).`;
      writeAppLog('WARN', 'whatsapp.meta.verify_failed', { status: resp.status, message: msg });
      return { ok: false, error: msg };
    }
    writeAppLog('INFO', 'whatsapp.meta.verified', {
      verifiedName: data.verified_name,
      displayPhone: data.display_phone_number,
    });
    return {
      ok: true,
      verifiedName: data.verified_name || '',
      displayPhoneNumber: data.display_phone_number || '',
    };
  }

  const recipient = normalizeWhatsAppRecipient(toPhone);
  if (!recipient || recipient.length < 10 || !message.trim()) {
    const err = new Error('Recipient WhatsApp number and message text are required.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const sendUrl = `https://graph.facebook.com/v21.0/${encodeURIComponent(cleanPhoneId)}/messages`;
  const sendResp = await fetch(sendUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cleanToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: recipient,
      type: 'text',
      text: { body: message.trim() },
    }),
  });
  const sendData = (await sendResp.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string };
  };
  if (!sendResp.ok) {
    const msg = sendData?.error?.message || `Meta WhatsApp send failed (HTTP ${sendResp.status}).`;
    writeAppLog('WARN', 'whatsapp.meta.send_failed', { status: sendResp.status, message: msg });
    return { ok: false, error: msg };
  }

  const messageId = sendData.messages?.[0]?.id || '';
  writeAppLog('INFO', 'whatsapp.meta.sent', { messageId, recipient });
  return { ok: true, messageId };
}
