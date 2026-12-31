import BackTrigger from '@/components/BackTrigger';

export default function DetailBackButton({ href, label }: { href: string; label?: string }) {
  return <BackTrigger className="detail-back-button" href={href} replace>
    {label}
  </BackTrigger>;
}
