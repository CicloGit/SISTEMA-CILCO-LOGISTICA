export interface DailyOperationSnapshot {
  date: string;
  orders: number;
  deliveredOrders: number;
  revenue: number;
  divergences: number;
}

export interface KpiReport {
  periodStart: string;
  periodEnd: string;
  orders: number;
  deliveredOrders: number;
  deliveryRate: number;
  divergenceRate: number;
  revenue: number;
  averageTicket: number;
}

export function buildKpiReport(snapshots: DailyOperationSnapshot[]): KpiReport {
  if (snapshots.length === 0) {
    return {
      periodStart: '',
      periodEnd: '',
      orders: 0,
      deliveredOrders: 0,
      deliveryRate: 0,
      divergenceRate: 0,
      revenue: 0,
      averageTicket: 0,
    };
  }

  const orderedSnapshots = [...snapshots].sort((left, right) =>
    left.date.localeCompare(right.date),
  );

  const orders = snapshots.reduce((total, snapshot) => total + snapshot.orders, 0);
  const deliveredOrders = snapshots.reduce(
    (total, snapshot) => total + snapshot.deliveredOrders,
    0,
  );
  const divergences = snapshots.reduce((total, snapshot) => total + snapshot.divergences, 0);
  const revenue = snapshots.reduce((total, snapshot) => total + snapshot.revenue, 0);

  return {
    periodStart: orderedSnapshots[0].date,
    periodEnd: orderedSnapshots[orderedSnapshots.length - 1].date,
    orders,
    deliveredOrders,
    deliveryRate: orders === 0 ? 0 : deliveredOrders / orders,
    divergenceRate: orders === 0 ? 0 : divergences / orders,
    revenue,
    averageTicket: orders === 0 ? 0 : revenue / orders,
  };
}
