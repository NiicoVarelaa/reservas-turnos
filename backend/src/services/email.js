const { transporter, isMailConfigured } = require('../config/mailer')
const { renderPasswordResetEmail } = require('./emailTemplates')
const logger = require('../utils/logger')

const DEFAULT_FROM = process.env.MAIL_FROM || 'no-reply@smilebook.app'

class EmailService {
  async sendPasswordReset(user, resetLink) {
    try {
      const { subject, text, html } = renderPasswordResetEmail({
        name: user.full_name,
        resetLink,
      })

      if (!isMailConfigured()) {
        // No SMTP configured — log the link so it can still be used in development
        logger.warn(`[email] SMTP not configured. Password reset link for ${user.email}: ${resetLink}`)
        return { dev: true, resetLink }
      }

      const info = await transporter.sendMail({
        from: DEFAULT_FROM,
        to: user.email,
        subject,
        text,
        html,
      })

      logger.info(`[email] Password reset email sent to ${user.email}: ${info.messageId}`)
      return { sent: true }
    } catch (error) {
      logger.error(`[email] Failed to send password reset to ${user.email}:`, error.message)
      throw error
    }
  }
}

module.exports = new EmailService()
