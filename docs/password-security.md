# Password Security

This document outlines the password security features implemented in the authentication system.

## Password Policy

The system enforces a configurable password policy with the following default requirements:

- Minimum length: 8 characters
- Must contain at least one uppercase letter
- Must contain at least one lowercase letter
- Must contain at least one number
- Must contain at least one special character
- Maximum password age: 90 days
- Password reuse prevention: Last 5 passwords cannot be reused
- Password breach detection: Passwords are checked against known data breaches
- Minimum entropy requirement: Ensures passwords have sufficient complexity

## Breach Detection

The system integrates with the "Have I Been Pwned" API to check if passwords have been compromised in known data breaches. This is done securely using the k-anonymity model, which means:

1. The password is hashed using SHA-1
2. Only the first 5 characters of the hash are sent to the API
3. The API returns a list of hash suffixes that match the prefix
4. The system locally checks if the full hash is in the returned list

This approach ensures that the actual password is never transmitted to the external service.

## Password Entropy

In addition to the traditional complexity rules, the system also calculates the entropy of passwords to ensure they have sufficient complexity. Entropy is a measure of password strength based on:

- Password length
- Character set diversity (uppercase, lowercase, numbers, special characters)
- Unpredictability

The default minimum entropy requirement is 50 bits, which generally requires a password that is:
- 8 characters with a mix of all character types, or
- 10-12 characters with a more limited character set

## Account Lockout

To prevent brute force attacks, the system implements an account lockout mechanism:

- After 5 failed login attempts, the account is temporarily locked
- Default lockout duration: 15 minutes
- Failed login attempts are reset after a successful login

## Password Reset

The password reset process includes several security measures:

- Reset tokens are single-use and time-limited (24 hours)
- Tokens are securely generated with high entropy
- Reset emails are rate-limited to prevent abuse
- New passwords must meet all policy requirements, including breach checks

## Configuration

Password security settings can be configured through environment variables:

```
PASSWORD_MIN_LENGTH=8
PASSWORD_REQUIRE_UPPERCASE=true
PASSWORD_REQUIRE_LOWERCASE=true
PASSWORD_REQUIRE_NUMBERS=true
PASSWORD_REQUIRE_SPECIAL=true
PASSWORD_MAX_AGE=90
PASSWORD_PREVENT_REUSE=5
PASSWORD_LOCKOUT_THRESHOLD=5
PASSWORD_LOCKOUT_DURATION=15
PASSWORD_CHECK_BREACHED=true
PASSWORD_MIN_ENTROPY=50
```

## Security Considerations

- **Password Storage**: Passwords are hashed using bcrypt with a work factor of 12
- **User Enumeration**: Login error messages do not reveal if a username exists
- **Timing Attacks**: Constant-time comparison for security-sensitive operations
- **Secure Headers**: HTTP security headers to prevent various attacks
- **CSRF Protection**: Anti-CSRF measures for authentication flows 