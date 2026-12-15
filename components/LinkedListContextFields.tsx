import {linkedListContextEntries} from '@/lib/linked-record-list';

export default function LinkedListContextFields({filters}: {filters: Record<string, string | string[] | undefined>}) {
  return <>{linkedListContextEntries(filters).map(([name, value]) => <input key={name} type="hidden" name={name} value={value}/>)}</>;
}
