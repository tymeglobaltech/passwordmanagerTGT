import { google, admin_directory_v1 } from 'googleapis';

/**
 * Google Workspace Admin SDK (Directory API) access.
 *
 * Distinct from GoogleAuthService, which only verifies inbound SSO ID tokens.
 * This service holds *write* access to the directory: it can set the password
 * of any account in the domain. Treat the service-account key as equivalent to
 * domain-wide credentials.
 *
 * Authentication is a service account with domain-wide delegation, impersonating
 * a real Workspace admin (`subject`) - a service account has no standing of its
 * own in Workspace and cannot act without impersonating someone.
 */

const ALLOWED_SSO_DOMAIN = process.env.ALLOWED_SSO_DOMAIN || 'tymeglobal.com';

// Writing a password needs admin.directory.user. The .user.security scope is
// only required to revoke existing sessions, which this service does not do.
const SCOPES = ['https://www.googleapis.com/auth/admin.directory.user'];

export interface GoogleDirectoryUser {
  primaryEmail: string;
  fullName: string;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  suspended: boolean;
}

export class GoogleDirectoryService {
  private static cachedClient: admin_directory_v1.Admin | null = null;

  /**
   * Whether the Admin SDK credentials are configured. Callers use this to fail
   * with a clear message instead of a confusing auth error from googleapis.
   */
  static isConfigured(): boolean {
    return Boolean(
      process.env.GOOGLE_SA_CLIENT_EMAIL &&
        process.env.GOOGLE_SA_PRIVATE_KEY &&
        process.env.GOOGLE_ADMIN_IMPERSONATE_EMAIL
    );
  }

  /**
   * The domain this service is permitted to touch. Read from the server's own
   * configuration, never from request input.
   */
  static allowedDomain(): string {
    return ALLOWED_SSO_DOMAIN;
  }

  /**
   * True if the address belongs to the configured domain. Compared
   * case-insensitively on the portion after the final '@'.
   */
  static isDomainEmail(email: string): boolean {
    const at = email.lastIndexOf('@');
    if (at === -1) return false;
    return email.slice(at + 1).toLowerCase() === ALLOWED_SSO_DOMAIN.toLowerCase();
  }

  private static client(): admin_directory_v1.Admin {
    if (this.cachedClient) return this.cachedClient;

    const clientEmail = process.env.GOOGLE_SA_CLIENT_EMAIL;
    const impersonate = process.env.GOOGLE_ADMIN_IMPERSONATE_EMAIL;
    // Keys pasted into .env carry literal \n rather than real newlines; the JWT
    // signer needs real ones or it rejects the PEM.
    const privateKey = (process.env.GOOGLE_SA_PRIVATE_KEY || '').replace(/\n/g, '\n');

    if (!clientEmail || !privateKey || !impersonate) {
      throw new Error('Google Admin SDK credentials are not configured');
    }

    // Constructed via google.auth rather than a direct google-auth-library
    // import: the tree carries two copies of that package, and the JWT class
    // from the other one is not assignable to what googleapis expects.
    const auth = new google.auth.JWT({
      email: clientEmail,
      key: privateKey,
      scopes: SCOPES,
      subject: impersonate,
    });

    this.cachedClient = google.admin({ version: 'directory_v1', auth });
    return this.cachedClient;
  }

  /**
   * Look up a directory user. Returns null when the account does not exist,
   * so callers can distinguish "no such user" from a genuine API failure.
   */
  static async getUser(email: string): Promise<GoogleDirectoryUser | null> {
    try {
      const res = await this.client().users.get({ userKey: email });
      const user = res.data;
      return {
        primaryEmail: user.primaryEmail || email,
        fullName: user.name?.fullName || '',
        isSuperAdmin: Boolean(user.isAdmin),
        isAdmin: Boolean(user.isAdmin || user.isDelegatedAdmin),
        suspended: Boolean(user.suspended),
      };
    } catch (error: any) {
      if (error?.code === 404 || error?.response?.status === 404) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Set a user's Google Workspace password.
   *
   * The password is sent as plaintext over TLS and hashed by Google. It is
   * never logged here, and must not be included in any error surfaced to a
   * caller.
   */
  static async setPassword(
    email: string,
    newPassword: string,
    changePasswordAtNextLogin: boolean
  ): Promise<void> {
    await this.client().users.update({
      userKey: email,
      requestBody: {
        password: newPassword,
        changePasswordAtNextLogin,
      },
    });
  }
}
