import { type Prisma } from '../../generated/prisma/client.js';

/** Client capable d'écrire le journal : transaction (`tx`) ou `PrismaService`. */
export type AuditDb = Pick<Prisma.TransactionClient, 'auditLog'>;

/** Entrée du journal d'audit (ajout seul) ; `action` suit le format « domaine.action ». */
export type AuditEntry = Omit<Prisma.AuditLogUncheckedCreateInput, 'id' | 'createdAt'>;

/**
 * Point d'écriture unique du journal d'audit. À appeler dans la transaction de l'action journalisée
 * (même atomicité) ; la promesse Prisma est renvoyée telle quelle pour rester utilisable dans un lot
 * `$transaction([...])`. Ne jamais y placer de donnée sensible (contenu médical, réponses, secrets).
 */
export function recordAudit(db: AuditDb, entry: AuditEntry) {
  return db.auditLog.create({ data: entry });
}
