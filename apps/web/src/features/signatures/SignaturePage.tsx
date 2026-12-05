/*
 * "My signature": draw or upload your e-signature, ported from the GAS app's SignaturePage. It prints
 * over your name as the applicant, and signatories use it when they click E-sign.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { adminKeys, getBootstrap } from '../admin/admin.api';
import { useAuth } from '../auth/useAuth';
import { getMySignature, saveMySignature, signatureKeys } from './signatures.api';
import { preparePad, toPng } from './signaturePad';

export function SignaturePage() {
  const { me } = useAuth();
  const queryClient = useQueryClient();
  const current = useQuery({ queryKey: signatureKeys.mine, queryFn: getMySignature });
  const bootstrap = useQuery({ queryKey: adminKeys.bootstrap, queryFn: getBootstrap });
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState(false);
  const pad = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const drew = useRef(false);

  useEffect(() => {
    if (pad.current) {
      preparePad(pad.current);
    }
  }, []);

  const clear = () => {
    const canvas = pad.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    drew.current = false;
    setDraft(null);
  };
  const save = useMutation({
    mutationFn: saveMySignature,
    onSuccess: async () => {
      clear();
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: signatureKeys.mine });
      await queryClient.invalidateQueries({ queryKey: ['session'] });
    },
  });

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top] as const;
  };
  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    const ctx = event.currentTarget.getContext('2d');
    ctx?.beginPath();
    ctx?.moveTo(...point(event));
  };
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) {
      return;
    }
    const ctx = event.currentTarget.getContext('2d');
    ctx?.lineTo(...point(event));
    ctx?.stroke();
    drew.current = true;
  };
  const up = () => {
    drawing.current = false;
    if (drew.current && pad.current) {
      setSaved(false);
      setDraft(toPng(pad.current, pad.current.width, pad.current.height));
    }
  };
  const upload = (file: File) => {
    const image = new Image();
    image.onload = () => {
      setSaved(false);
      setDraft(toPng(image, image.naturalWidth, image.naturalHeight));
    };
    image.onerror = () => setProblem('That file is not an image we can read. Use PNG or JPG.');
    image.src = URL.createObjectURL(file);
  };

  const shown = draft ?? current.data?.pngBase64 ?? null;
  return (
    <AppShell title="My signature">
      <p className="text-sm text-muted">
        Your e-signature prints over your name as the applicant on the leave forms you file. If you sign for
        others, it is also used when you click E-sign. It is kept in private storage only the system can read.
      </p>
      {bootstrap.data && !bootstrap.data.settings.esignEnabled && me?.isSignatory && (
        <p className="rounded-md border border-line bg-amber-50 p-3 text-sm">
          E-signing for signatories is not switched on yet. Your signature still prints on your own leave
          forms.
        </p>
      )}
      {problem && <p className="text-sm text-danger">{problem}</p>}
      <ErrorNote error={current.error ?? save.error} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4">
          <h2 className="text-lg font-semibold">Draw or upload</h2>
          <canvas
            ref={pad}
            className="h-40 w-full touch-none rounded-md border border-dashed border-line bg-white"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerLeave={up}
            aria-label="Signature pad: draw your signature here"
          />
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={clear}>
              Clear
            </Button>
            <label className="inline-flex cursor-pointer items-center rounded-md border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50 focus-within:outline-2 focus-within:outline-focus">
              Upload a scanned signature
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) {
                    upload(file);
                  }
                }}
              />
            </label>
          </div>
          <p className="text-sm text-muted">
            For an upload, sign in dark ink on white paper and crop close to the signature.
          </p>
        </section>
        <section className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4">
          <h2 className="text-lg font-semibold">{draft ? 'New signature' : 'On file'}</h2>
          {shown ? (
            <img
              className="max-h-40 self-start"
              src={`data:image/png;base64,${shown}`}
              alt={draft ? 'New signature preview' : 'Signature on file'}
            />
          ) : (
            <p className="text-sm text-muted">
              {current.isPending ? 'Loading…' : 'No signature on file yet.'}
            </p>
          )}
          {draft && (
            <Button className="self-start" onClick={() => save.mutate(draft)} disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save as my signature'}
            </Button>
          )}
          {saved && (
            <p className="text-sm text-green-800" role="status">
              Signature saved.
            </p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
