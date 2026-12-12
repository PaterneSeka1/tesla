'use client';

import { civilDateAt, formatDeadline } from '@tesla/shared';
import { FormField, fieldA11y } from '@/components/form-field';
import { Input } from '@/components/ui/input';
import { type DeadlineValue, resolveDeadline } from '@/lib/learning/assignment-form';

const HINT = 'Sans heure : remise possible jusqu’à la fin de la journée (heure d’Abidjan).';

/**
 * Échéance de remise (D224) : date civile à Abidjan et heure facultative, contrôlée par le parent.
 * Le libellé lu à voix haute reprend l'échéance exacte calculée.
 */
export function DeadlineFields({
  id,
  value,
  onChange,
  legend = 'Date limite de remise',
}: {
  id: string;
  value: DeadlineValue;
  onChange: (value: DeadlineValue) => void;
  legend?: string;
}) {
  const { dueAt, error } = resolveDeadline(value, new Date());
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id={`${id}-date`} label="Date limite" required error={error} hint={HINT}>
          <Input
            type="date"
            min={civilDateAt(new Date())}
            value={value.date}
            required
            onChange={(event) => onChange({ ...value, date: event.target.value })}
            {...fieldA11y(`${id}-date`, error, HINT)}
          />
        </FormField>
        <FormField id={`${id}-time`} label="Heure limite (facultative)">
          <Input
            id={`${id}-time`}
            type="time"
            value={value.time}
            onChange={(event) => onChange({ ...value, time: event.target.value })}
          />
        </FormField>
      </div>
      {dueAt && (
        <p className="text-sm" aria-live="polite">
          {formatDeadline(dueAt)}.
        </p>
      )}
    </fieldset>
  );
}
