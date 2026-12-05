const BRAND = {
  name: 'Smile Book',
  primary: '#00367a',
  teal: '#11b5c0',
  navy: '#04254e',
}

const FONT_STACK =
  "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

const COLORS = {
  page: '#eef4f8',
  card: '#ffffff',
  border: '#e2ebf0',
  heading: '#0a1b2e',
  text: '#33475b',
  muted: '#5a6b7b',
  panel: '#f4f9fb',
  link: '#0e8f99',
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderPasswordResetEmail({ name = '', resetLink, expiresInMinutes = 30 } = {}) {
  const safeName = String(name || '').trim()
  const greeting = safeName ? `Hola, ${escapeHtml(safeName)}` : 'Hola'
  const safeLink = escapeHtml(resetLink)
  const year = new Date().getFullYear()
  const subject = 'Restablecé tu contraseña — Smile Book'

  const text = [
    greeting,
    '',
    'Recibimos una solicitud para restablecer la contraseña de tu cuenta en Smile Book.',
    '',
    `Para elegir una nueva contraseña, ingresá al siguiente enlace (válido por ${expiresInMinutes} minutos y de un solo uso):`,
    '',
    resetLink,
    '',
    'Si no solicitaste este cambio, podés ignorar este correo. Tu contraseña actual seguirá siendo válida.',
    '',
    '— Smile Book',
  ].join('\n')

  const html = `<!doctype html>
<html lang="es" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="x-apple-disable-message-reformatting" />
    <meta name="color-scheme" content="light dark" />
    <meta name="supported-color-schemes" content="light dark" />
    <title>${escapeHtml(subject)}</title>
    <style>
      @media (prefers-color-scheme: dark) {
        .email-page { background-color: #071a2b !important; }
        .email-card { background-color: #0b2236 !important; border-color: #17364f !important; }
        .email-panel { background-color: #0f2a41 !important; border-color: #17364f !important; }
        .email-footer { background-color: #081d2f !important; border-color: #17364f !important; }
        .email-heading { color: #e6eef5 !important; }
        .email-text { color: #c8d6e2 !important; }
        .email-muted { color: #9fb3c4 !important; }
        .email-link { color: #2fd3dd !important; }
      }
    </style>
  </head>
  <body class="email-page" style="margin:0;padding:0;width:100%;background-color:${COLORS.page};">
    <div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;color:transparent;">
      Recibimos una solicitud para restablecer tu contraseña. El enlace vence en ${expiresInMinutes} minutos.
    </div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-page" style="background-color:${COLORS.page};">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">

            <!-- Header -->
            <tr>
              <td style="background-color:${BRAND.primary};border-radius:20px 20px 0 0;padding:26px 32px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="font-family:${FONT_STACK};font-size:18px;font-weight:700;letter-spacing:-0.01em;color:#ffffff;">
                      Smile <span style="color:${BRAND.teal};">Book</span>
                    </td>
                    <td align="right" style="vertical-align:middle;">
                      <span style="display:inline-block;width:40px;height:4px;border-radius:999px;background-color:${BRAND.teal};"></span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Body -->
            <tr>
              <td class="email-card" style="background-color:${COLORS.card};border-left:1px solid ${COLORS.border};border-right:1px solid ${COLORS.border};padding:36px 32px;">
                <h1 class="email-heading" style="margin:0 0 12px;font-family:${FONT_STACK};font-size:22px;line-height:1.3;font-weight:700;color:${COLORS.heading};">
                  ${greeting}
                </h1>
                <p class="email-text" style="margin:0 0 16px;font-family:${FONT_STACK};font-size:15px;line-height:1.6;color:${COLORS.text};">
                  Recibimos una solicitud para restablecer la contraseña de tu cuenta en ${BRAND.name}.
                </p>
                <p class="email-text" style="margin:0 0 24px;font-family:${FONT_STACK};font-size:15px;line-height:1.6;color:${COLORS.text};">
                  Para elegir una nueva contraseña, hacé clic en el siguiente botón:
                </p>

                <!-- Button -->
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">
                  <tr>
                    <td align="center" bgcolor="${BRAND.primary}" style="border-radius:12px;">
                      <a href="${safeLink}" target="_blank" rel="noopener" style="display:inline-block;padding:14px 28px;font-family:${FONT_STACK};font-size:15px;font-weight:700;line-height:1;color:#ffffff;text-decoration:none;border-radius:12px;">
                        Restablecer contraseña
                      </a>
                    </td>
                  </tr>
                </table>

                <p class="email-muted" style="margin:0 0 24px;font-family:${FONT_STACK};font-size:13px;line-height:1.6;color:${COLORS.muted};">
                  El enlace es válido por ${expiresInMinutes} minutos y solo puede usarse una vez.
                </p>

                <!-- Fallback link -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-panel" style="background-color:${COLORS.panel};border:1px solid ${COLORS.border};border-radius:12px;">
                  <tr>
                    <td style="padding:16px;">
                      <p class="email-muted" style="margin:0 0 6px;font-family:${FONT_STACK};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${COLORS.muted};">
                        ¿El botón no funciona?
                      </p>
                      <p class="email-muted" style="margin:0;font-family:${FONT_STACK};font-size:13px;line-height:1.6;color:${COLORS.muted};">
                        Copiá y pegá este enlace en tu navegador:
                      </p>
                      <p style="margin:8px 0 0;font-family:${FONT_STACK};font-size:13px;line-height:1.6;word-break:break-all;">
                        <a class="email-link" href="${safeLink}" target="_blank" rel="noopener" style="color:${COLORS.link};text-decoration:underline;">${safeLink}</a>
                      </p>
                    </td>
                  </tr>
                </table>

                <p class="email-muted" style="margin:28px 0 0;font-family:${FONT_STACK};font-size:14px;line-height:1.6;color:${COLORS.muted};">
                  Si no solicitaste este cambio, podés ignorar este correo. Tu contraseña actual seguirá siendo válida.
                </p>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td class="email-footer" style="background-color:${COLORS.panel};border:1px solid ${COLORS.border};border-top:0;border-radius:0 0 20px 20px;padding:24px 32px;text-align:center;">
                <p class="email-heading" style="margin:0 0 4px;font-family:${FONT_STACK};font-size:13px;font-weight:700;color:${COLORS.heading};">
                  ${BRAND.name}
                </p>
                <p class="email-muted" style="margin:0;font-family:${FONT_STACK};font-size:12px;line-height:1.6;color:${COLORS.muted};">
                  Este es un mensaje automático, no respondas a este correo.
                </p>
                <p class="email-muted" style="margin:8px 0 0;font-family:${FONT_STACK};font-size:12px;line-height:1.6;color:${COLORS.muted};">
                  © ${year} ${BRAND.name}. Todos los derechos reservados.
                </p>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

  return { subject, text, html }
}

module.exports = {
  BRAND,
  escapeHtml,
  renderPasswordResetEmail,
}
