import BackTrigger from '@/components/BackTrigger';

export default function DetailBackButton({ href }: { href: string }) {
  return <BackTrigger className="detail-back-button" href={href} replace>
    Indietro
  </BackTrigger>;
}
