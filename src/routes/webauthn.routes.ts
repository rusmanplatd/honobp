import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import {
  getRegistrationOptions,
  verifyRegistration,
  getAuthenticationOptions,
  verifyAuthentication,
  getUserCredentials,
  deleteCredential,
  updateCredentialName,
} from "../controllers/webauthn.controller";
import {
  registerCredentialSchema,
  verifyRegistrationSchema,
  authenticateSchema,
  registrationOptionsResponseSchema,
  verifyRegistrationResponseSchema,
  authenticationOptionsResponseSchema,
  verifyAuthenticationResponseSchema,
  credentialsResponseSchema,
  successResponseSchema,
  updateCredentialNameSchema,
} from "../schemas/webauthn.schema";
import { authMiddleware } from "../middlewares/auth";
import { tenantMiddleware } from "../middlewares/tenant";
import {
  permissionMiddleware,
  anyPermissionMiddleware,
} from "../middlewares/permission";
import { contextPermissionMiddleware } from "../middlewares/contextPermission";
import { z } from "zod";

const router = new OpenAPIHono();

// Apply tenant middleware
router.use("/*", tenantMiddleware());

// Apply authentication middleware to most routes except public authentication
router.use("/authenticate/verify", tenantMiddleware());
router.use("/register/*", authMiddleware());
router.use("/credentials/*", authMiddleware());
router.use("/authenticate/options", authMiddleware());

// Apply permission middleware for credential management
// Users need 'security:webauthn:manage' permission to manage their credentials
router.use(
  "/register/options",
  permissionMiddleware("security:webauthn:manage"),
);
router.use(
  "/register/verify",
  permissionMiddleware("security:webauthn:manage"),
);

// For credential management, check if the user owns the credential or has admin permissions
router.use("/credentials/:credentialId", (c, next) => {
  const credentialId = c.req.param("credentialId");
  return contextPermissionMiddleware("security:webauthn:manage", (ctx) => ({
    credentialId: ctx.req.param("credentialId"),
    userId: ctx.get("userId"),
    action: ctx.req.method === "DELETE" ? "delete" : "update",
    resource: "webauthn-credential",
  }))(c, next);
});

// Registration options
router
  .openapi(
    createRoute({
      method: "post",
      path: "/register/options",
      tags: ["WebAuthn"],
      summary: "Get WebAuthn registration options",
      description: "Get options for registering a new WebAuthn credential",
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            "application/json": {
              schema: registerCredentialSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: "Registration options",
          content: {
            "application/json": {
              schema: registrationOptionsResponseSchema,
            },
          },
        },
        401: {
          description: "Unauthorized",
          content: {
            "application/json": {
              schema: successResponseSchema,
            },
          },
        },
        403: {
          description: "Forbidden - Insufficient permissions",
          content: {
            "application/json": {
              schema: successResponseSchema,
            },
          },
        },
      },
    }),
    getRegistrationOptions,
  )

  // Verify registration
  .openapi(
    createRoute({
      method: "post",
      path: "/register/verify",
      tags: ["WebAuthn"],
      summary: "Verify WebAuthn registration",
      description: "Verify a WebAuthn registration response",
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            "application/json": {
              schema: verifyRegistrationSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: "Registration verified",
          content: {
            "application/json": {
              schema: verifyRegistrationResponseSchema,
            },
          },
        },
        400: {
          description: "Invalid registration response",
          content: {
            "application/json": {
              schema: successResponseSchema,
            },
          },
        },
      },
    }),
    verifyRegistration,
  )

  // Authentication options
  .openapi(
    createRoute({
      method: "post",
      path: "/authenticate/options",
      tags: ["WebAuthn"],
      summary: "Get WebAuthn authentication options",
      description: "Get options for authenticating with WebAuthn",
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Authentication options",
          content: {
            "application/json": {
              schema: authenticationOptionsResponseSchema,
            },
          },
        },
      },
    }),
    getAuthenticationOptions,
  )

  // Verify authentication
  .openapi(
    createRoute({
      method: "post",
      path: "/authenticate/verify",
      tags: ["WebAuthn"],
      summary: "Verify WebAuthn authentication",
      description: "Verify a WebAuthn authentication response",
      request: {
        body: {
          content: {
            "application/json": {
              schema: authenticateSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: "Authentication verified",
          content: {
            "application/json": {
              schema: verifyAuthenticationResponseSchema,
            },
          },
        },
        401: {
          description: "Authentication failed",
          content: {
            "application/json": {
              schema: successResponseSchema,
            },
          },
        },
      },
    }),
    verifyAuthentication,
  )

  // List credentials
  .openapi(
    createRoute({
      method: "get",
      path: "/credentials",
      tags: ["WebAuthn"],
      summary: "List WebAuthn credentials",
      description: "List all WebAuthn credentials for the current user",
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "List of credentials",
          content: {
            "application/json": {
              schema: credentialsResponseSchema,
            },
          },
        },
      },
    }),
    getUserCredentials,
  )

  // Delete credential
  .openapi(
    createRoute({
      method: "delete",
      path: "/credentials/:credentialId",
      tags: ["WebAuthn"],
      summary: "Delete WebAuthn credential",
      description: "Delete a WebAuthn credential",
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Credential deleted",
          content: {
            "application/json": {
              schema: successResponseSchema,
            },
          },
        },
        404: {
          description: "Credential not found",
          content: {
            "application/json": {
              schema: successResponseSchema,
            },
          },
        },
      },
    }),
    deleteCredential,
  )

  // Update credential name
  .openapi(
    createRoute({
      method: "put",
      path: "/credentials/:credentialId",
      tags: ["WebAuthn"],
      summary: "Update WebAuthn credential name",
      description: "Update the name of a WebAuthn credential",
      security: [{ bearerAuth: [] }],
      request: {
        body: {
          content: {
            "application/json": {
              schema: updateCredentialNameSchema,
            },
          },
        },
      },
      responses: {
        200: {
          description: "Credential name updated",
          content: {
            "application/json": {
              schema: successResponseSchema,
            },
          },
        },
        404: {
          description: "Credential not found",
          content: {
            "application/json": {
              schema: successResponseSchema,
            },
          },
        },
      },
    }),
    updateCredentialName,
  );

// Mount WebAuthn routes
router.route("/", router);

export default router;
