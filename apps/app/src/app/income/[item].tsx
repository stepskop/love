import { IncomePage } from '../../features/income/IncomePage';

/**
 * On the phone, the form on its own screen. The name differs from `open`, because the list under
 * this screen gets the same values from the address and would show the form as well.
 */
export default function IncomeItem() {
  return <IncomePage param="item" />;
}
