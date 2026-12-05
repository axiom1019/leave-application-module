/*
 * "Print form" and "Download PDF" for one application, as in the GAS app's application window. The
 * form shows every signature recorded so far.
 */
import { useMutation } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { printHtml } from '../../lib/print';
import { getForm, pdfUrl } from './applications.api';

export function PrintButtons({ applicationId }: { applicationId: string }) {
  const print = useMutation({
    mutationFn: () => getForm(applicationId),
    onSuccess: (form) => printHtml(form.html),
  });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => print.mutate()} disabled={print.isPending}>
          {print.isPending ? 'Preparing…' : 'Print form'}
        </Button>
        <a
          href={pdfUrl(applicationId)}
          download
          className="inline-flex items-center justify-center rounded-md border border-line bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Download PDF
        </a>
      </div>
      <ErrorNote error={print.error} />
    </div>
  );
}
