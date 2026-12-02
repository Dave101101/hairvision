import { ButtonLink } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center px-4 text-center">
      <div>
        <p className="font-display text-8xl font-light gold-text">404</p>
        <h1 className="mt-2 text-3xl font-light">This look doesn’t exist (yet).</h1>
        <p className="mt-2 text-muted">The page or hairstyle you’re looking for isn’t here.</p>
        <ButtonLink to="/app/styles" className="mt-6">Browse hairstyles</ButtonLink>
      </div>
    </div>
  );
}
