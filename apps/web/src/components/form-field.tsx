import { Label } from '@/components/ui/label';

/** Libellé, aide et message d'erreur associés à un champ (aria-describedby fourni par l'appelant). */
export function FormField({
  id,
  label,
  error,
  hint,
  required = false,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {required && (
          <>
            <span className="text-destructive" aria-hidden>
              *
            </span>
            {/* L'astérisque seul n'est pas annoncé : la mention textuelle l'est (WCAG 3.3.2). */}
            <span className="sr-only"> (obligatoire)</span>
          </>
        )}
      </Label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Attributs d'accessibilité d'un champ selon son état. */
export function fieldA11y(id: string, error?: string, hint?: string) {
  return {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  } as const;
}
