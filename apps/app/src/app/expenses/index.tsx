import { SpendingPage } from '../../features/spending/SpendingPage';

/** The list, and on a wide screen the form for /expenses?open=... in it. */
export default function Spending() {
  return <SpendingPage param="open" />;
}
