import { ExternalLink } from "lucide-react";

export function EmbeddedApp({ title, src }: { title: string; src: string }) {
  return (
    <div className="flex h-[calc(100vh-6rem)] flex-col gap-2">
      <div className="flex items-center justify-end">
        <a href={src} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          Open in a new tab <ExternalLink className="h-3 w-3" />
        </a>
      </div>
      <iframe title={title} src={src} className="w-full flex-1 rounded-lg border border-border bg-card" allow="clipboard-write; geolocation; payment" />
    </div>
  );
}
