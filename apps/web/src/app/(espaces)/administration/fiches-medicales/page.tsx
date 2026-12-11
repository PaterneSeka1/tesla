import { PageHeading } from '@/components/page-heading';
import { MedicalDirectoryView } from './medical-directory';

export default function Page() {
  return (
    <>
      <PageHeading
        title="Fiches médicales"
        description="Consultation en lecture seule, réservée au responsable plein en fonction. Chaque consultation est enregistrée ; les fiches ne sont jamais conservées sur l’appareil."
      />
      <MedicalDirectoryView />
    </>
  );
}
