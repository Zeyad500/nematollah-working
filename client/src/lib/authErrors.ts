import { TRPCClientError } from "@trpc/client";

export function authErrorMessage(error: unknown): string {
  if (error instanceof TRPCClientError && error.data?.code) {
    const code = error.data.code;
    if (code === "UNAUTHORIZED" || code === "CONFLICT" || code === "FORBIDDEN" || code === "BAD_REQUEST") {
      return error.message;
    }
    if (code === "SERVICE_UNAVAILABLE") return error.message;
  }
  const message = error instanceof Error ? error.message : "";
  if (/JSON|Unexpected token|Failed to fetch|NetworkError|HTTP 404|HTTP 502|HTTP 503/i.test(message)) {
    return "Authentication API returned an invalid or unavailable response. Contact your administrator and check /api/ready.";
  }
  return "Authentication failed. Please try again or contact your administrator.";
}
