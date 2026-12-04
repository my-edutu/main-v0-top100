import { DeliveryCostChecker } from '../../_components/delivery-cost-checker'
import { INTERNATIONAL_DISPATCH_PATH } from '@/lib/festival/international-dispatch'

export default function DeliveryCostPage() {
  return <DeliveryCostChecker standalone internationalRequestHref={INTERNATIONAL_DISPATCH_PATH} />
}
