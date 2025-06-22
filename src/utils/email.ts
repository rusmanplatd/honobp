import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { logger } from './observability';

interface EmailOptions {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  from?: string;
  cc?: string | string[];
  bcc?: string | string[];
  replyTo?: string;
  attachments?: Array<{
    filename: string;
    content: string | Buffer;
    contentType?: string;
  }>;
}

// Create a transporter based on environment
const createTransporter = () => {
  if (env.NODE_ENV === 'development' || env.NODE_ENV === 'test') {
    // Use ethereal email for development/testing
    return nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: env.SMTP_USER || 'ethereal_user',
        pass: env.SMTP_PASSWORD || 'ethereal_password',
      },
    });
  } else {
    // Use configured SMTP server for production
    return nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: parseInt(env.SMTP_PORT || '587'),
      secure: env.SMTP_SECURE === 'true',
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASSWORD,
      },
    });
  }
};

/**
 * Send an email
 */
export async function sendEmail(options: EmailOptions): Promise<boolean> {
  try {
    const transporter = createTransporter();
    
    const mailOptions = {
      from: options.from || env.SMTP_FROM || 'noreply@example.com',
      to: Array.isArray(options.to) ? options.to.join(',') : options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
      cc: options.cc,
      bcc: options.bcc,
      replyTo: options.replyTo,
      attachments: options.attachments,
    };
    
    const info = await transporter.sendMail(mailOptions);
    
    if (env.NODE_ENV === 'development') {
      logger.info('Email sent (development mode)', {
        messageId: info.messageId,
        previewUrl: nodemailer.getTestMessageUrl(info),
      });
    } else {
      logger.info('Email sent', {
        messageId: info.messageId,
        to: options.to,
        subject: options.subject,
      });
    }
    
    return true;
  } catch (error) {
    logger.error('Failed to send email', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      to: options.to,
      subject: options.subject,
    });
    
    return false;
  }
}

/**
 * Send a test email to verify configuration
 */
export async function sendTestEmail(to: string): Promise<boolean> {
  return sendEmail({
    to,
    subject: 'Test Email',
    text: 'This is a test email to verify that the email configuration is working correctly.',
    html: '<p>This is a test email to verify that the email configuration is working correctly.</p>',
  });
} 