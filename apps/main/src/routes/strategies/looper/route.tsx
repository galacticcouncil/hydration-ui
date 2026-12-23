import { createFileRoute, Outlet } from "@tanstack/react-router"

export const Route = createFileRoute("/strategies/looper")({
  component: () => <Outlet />,
  staticData: { crumb: true },
})
