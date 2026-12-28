import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import type { StorefrontHero } from 'shared';
import { Choices } from '@/components/dashboard/ReportSection';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ErrorNotice, errorMessage } from '@/components/ui/notice';
import { Textarea } from '@/components/ui/textarea';
import { useUpdateStorefrontHero } from '@/hooks/useSettings';
import { useIsMobile } from '@/hooks/use-mobile';
import { toast } from '@/lib/toast';
import { cn } from '@/lib/utils';

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

/** Edits the photo and words at the top of the shop's homepage. Mount it only while open, so it starts from what is saved. */
export function HomepageDialog({ hero, onClose }: { hero: StorefrontHero; onClose: () => void }) {
  const update = useUpdateStorefrontHero();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<'phone' | 'computer'>(useIsMobile() ? 'phone' : 'computer');
  const [eyebrow, setEyebrow] = useState(hero.eyebrow);
  const [title, setTitle] = useState(hero.title);
  const [subtitle, setSubtitle] = useState(hero.subtitle);
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [fileError, setFileError] = useState('');

  const previewUrl = useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  const shownImage = previewUrl ?? (removeImage ? null : hero.image_url);
  const dirty = eyebrow !== hero.eyebrow || title !== hero.title || subtitle !== hero.subtitle || image !== null || removeImage;

  const pickFile = (file: File | undefined) => {
    setFileError('');
    if (!file) return;
    if (!file.type.startsWith('image/')) return setFileError('Choose an image file (JPEG, PNG, WebP or HEIC).');
    if (file.size > MAX_IMAGE_BYTES) return setFileError('Image must be 15MB or smaller.');
    setImage(file);
    setRemoveImage(false);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await update.mutateAsync({ eyebrow, title, subtitle, image, removeImage });
    } catch {
      return; // Shown below from update.error.
    }
    toast.success('Homepage updated. It’s live in the shop now.');
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }} dirty={dirty && !update.isPending}>
      <DialogContent phone="page" className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Homepage</DialogTitle>
          <DialogDescription>The first thing customers see in the shop.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-5">
          <div className="space-y-3">
            <Choices label="Preview" value={view} onChange={setView} options={[{ value: 'phone', label: 'Phone' }, { value: 'computer', label: 'Computer' }]} />
            {/* Close to how the shop crops the photo: its centre on phones, a wide strip on computers. */}
            <div className={cn('relative overflow-hidden rounded-2xl bg-[#2a221d]', view === 'phone' ? 'mx-auto aspect-[3/4] max-w-[240px]' : 'aspect-[21/9]')}>
              {shownImage && <img src={shownImage} alt="" className="absolute inset-0 size-full object-cover" />}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
              <div className="absolute inset-x-4 bottom-4 text-white">
                <p className="text-[10px] uppercase tracking-[0.14em] opacity-80">{eyebrow}</p>
                <p className="mt-1 whitespace-pre-line break-words font-serif text-xl leading-tight">{title}</p>
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              className="hidden"
              aria-label="Homepage photo"
              onChange={(event) => {
                pickFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={update.isPending}>
                <ImagePlus strokeWidth={1.7} />
                {shownImage ? 'Change photo' : 'Add photo'}
              </Button>
              {shownImage && (
                <Button type="button" variant="ghost" disabled={update.isPending} onClick={() => {
                  // A photo not saved yet goes back to the one in the shop.
                  if (image) setImage(null);
                  else setRemoveImage(true);
                }}>
                  <Trash2 strokeWidth={1.7} />
                  {image ? 'Undo new photo' : 'Remove photo'}
                </Button>
              )}
            </div>
            <ErrorNotice>{fileError}</ErrorNotice>
            <p className="text-sm text-muted-foreground">A wide photo works best, at least 2000 pixels across, with the subject in the middle.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="hero-title">Headline</Label>
            <Textarea id="hero-title" rows={2} value={title} maxLength={120} disabled={update.isPending} onChange={(event) => setTitle(event.target.value)} />
            <p className="text-sm text-muted-foreground">A second line shows in italics.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="hero-eyebrow">Small text above it</Label>
            <Input id="hero-eyebrow" value={eyebrow} maxLength={60} disabled={update.isPending} onChange={(event) => setEyebrow(event.target.value)} placeholder="e.g. The new season" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="hero-subtitle">Text below it</Label>
            <Textarea id="hero-subtitle" rows={2} value={subtitle} maxLength={240} disabled={update.isPending} onChange={(event) => setSubtitle(event.target.value)} />
          </div>
          {update.error && <ErrorNotice>{errorMessage(update.error, 'The homepage could not be saved. Check the photo and try again.')}</ErrorNotice>}
          <div className="phone-footer flex justify-end gap-3">
            <Button type="button" variant="outline" className="max-md:hidden" onClick={onClose} disabled={update.isPending}>Cancel</Button>
            <Button type="submit" needsInternet disabled={!dirty || update.isPending}>{update.isPending ? 'Saving…' : 'Save'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
