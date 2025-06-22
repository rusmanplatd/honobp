# Email Verification

This document outlines the email verification functionality implemented in the application.

## Overview

Email verification is an important security feature that helps confirm the identity of users and ensures that email addresses are valid and accessible by the users who provided them. The application provides a configurable email verification system that can be enabled or disabled based on requirements.

## Features

- **Configurable Requirement**: Email verification can be required or optional
- **Secure Token Generation**: One-time use tokens with expiration
- **Automatic Email Sending**: Verification emails are sent automatically upon registration
- **Resend Capability**: Users can request a new verification email if needed
- **Status Checking**: Users can check their verification status

## Flow

1. **Registration**: When a user registers, a verification token is generated and stored
2. **Email Sending**: A verification email is sent with a link containing the token
3. **Verification**: When the user clicks the link, the token is validated and their email is marked as verified
4. **Access Control**: If verification is required, certain features may be restricted until verification is complete

## API Endpoints

### Email Verification

- `POST /api/email-verification/verify`: Verify email with token
- `POST /api/email-verification/resend`: Resend verification email (authenticated)
- `GET /api/email-verification/status`: Check verification status (authenticated)

## Configuration

Email verification settings can be configured via environment variables:

```
# Email verification
REQUIRE_EMAIL_VERIFICATION=true
EMAIL_VERIFICATION_EXPIRY=24h
```

## Email Template

The verification email includes:

- A personalized greeting
- Clear instructions on how to verify the email
- A direct verification link
- Information about the expiration of the verification link
- What to do if the user did not request the account

## Security Considerations

- **Token Expiration**: Verification tokens expire after a configurable period (default: 24 hours)
- **One-time Use**: Tokens are invalidated after use
- **Secure Storage**: Tokens are stored securely in the database
- **Rate Limiting**: Verification endpoints are rate-limited to prevent abuse

## Implementation Details

The email verification system consists of:

1. **Email Verification Service**: Handles token generation, email sending, and verification
2. **Controller**: Provides API endpoints for verification actions
3. **Database Schema**: Stores verification tokens and status
4. **Email Templates**: Provides user-friendly verification emails

## User Experience

- Users receive clear feedback about their verification status
- The verification process is simple and straightforward
- Users can easily request a new verification email if needed
- The system provides helpful error messages if verification fails 