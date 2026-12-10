import { z } from "zod";
import { paginationSchema } from "@/validations/common.schema";

export const auditLogListQuerySchema = paginationSchema.extend({
  actorId: z.string().trim().min(1).max(100).optional(),
  action: z.string().trim().min(1).max(100).optional(),
  entityType: z.string().trim().min(1).max(100).optional(),
  entityId: z.string().trim().min(1).max(100).optional(),
});

export type AuditLogListQuery = z.infer<typeof auditLogListQuerySchema>;
