import { Suspense } from 'react';
import { PageHeading } from '@/components/page-heading';
import { TableSkeleton } from '@/components/query-state';
import { AssignmentsTracking } from './assignments-tracking';

export default function Page() {
  return (
    <>
      <PageHeading title="Suivi des travaux attribués" />
      <Suspense fallback={<TableSkeleton />}>
        <AssignmentsTracking />
      </Suspense>
    </>
  );
}
