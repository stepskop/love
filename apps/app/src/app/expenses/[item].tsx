import { SpendingPage } from '../../features/spending/SpendingPage';

/** On the phone, the form on its own screen. The name differs from `open`, see income/[item].tsx. */
export default function SpendingItem() {
  return <SpendingPage param="item" />;
}
