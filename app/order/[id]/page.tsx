import { OrderStatusClient } from "@/components/order-status-client";

type OrderPageProps = {
  params: Promise<{ id: string }>;
};

export default async function OrderPage({ params }: OrderPageProps) {
  const { id } = await params;
  return <OrderStatusClient orderId={id} />;
}
