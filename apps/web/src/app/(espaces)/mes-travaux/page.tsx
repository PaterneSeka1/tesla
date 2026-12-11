import { MyAssignments } from '@/components/assignments/my-assignments';
import { PageHeading } from '@/components/page-heading';

export default function Page() {
  return (
    <>
      <PageHeading
        title="Mes leçons à travailler"
        description="Leçons et évaluations attribuées par le responsable. L’échéance est celle de la remise : la leçon reste lisible ensuite."
      />
      <MyAssignments />
    </>
  );
}
