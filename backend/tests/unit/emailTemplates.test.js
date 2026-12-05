const { escapeHtml, renderPasswordResetEmail } = require('../../src/services/emailTemplates')

describe('emailTemplates', () => {
  describe('escapeHtml', () => {
    it('escapes HTML special characters', () => {
      expect(escapeHtml(`<a href="x">Tom & Jerry's</a>`)).toBe(
        '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;'
      )
    })

    it('handles null and undefined values', () => {
      expect(escapeHtml(null)).toBe('')
      expect(escapeHtml(undefined)).toBe('')
    })
  })

  describe('renderPasswordResetEmail', () => {
    const resetLink = 'http://localhost:5173/reset-password?token=abc123&lang=es'

    it('returns subject, text and html for the reset flow', () => {
      const email = renderPasswordResetEmail({ name: 'Ana', resetLink })

      expect(email.subject).toContain('Restablecé')
      expect(email.text).toContain('Hola, Ana')
      expect(email.text).toContain(resetLink)
      expect(email.text).toContain('30 minutos')
      expect(email.html).toContain('<!doctype html>')
      expect(email.html).toContain('Hola, Ana')
    })

    it('escapes user-provided values in the html body', () => {
      const { html } = renderPasswordResetEmail({
        name: '<script>alert(1)</script>',
        resetLink,
      })

      expect(html).not.toContain('<script>alert(1)</script>')
      expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    })

    it('escapes the reset link inside href attributes', () => {
      const { html } = renderPasswordResetEmail({ name: 'Ana', resetLink })

      expect(html).toContain('token=abc123&amp;lang=es')
      expect(html).not.toContain('token=abc123&lang=es')
    })

    it('uses a custom expiry when provided', () => {
      const { text, html } = renderPasswordResetEmail({
        name: 'Ana',
        resetLink,
        expiresInMinutes: 15,
      })

      expect(text).toContain('15 minutos')
      expect(html).toContain('15 minutos')
    })

    it('falls back to a plain greeting when there is no name', () => {
      const { text, html } = renderPasswordResetEmail({ resetLink })

      expect(text.split('\n')[0]).toBe('Hola')
      expect(html).not.toContain('Hola,')
    })
  })
})
