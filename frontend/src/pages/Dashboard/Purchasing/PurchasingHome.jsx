import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ClipboardList,
  Package,
  ShoppingCart,
  Truck,
  Wallet,
} from 'lucide-react'
import PageHeader from '@/components/dashboard/PageHeader'
import DashboardPanel from '@/components/dashboard/DashboardPanel'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

const FEATURES = [
  {
    icon: Truck,
    title: 'Proveedores',
    description: 'Contactos, condiciones de pago e historial de compras en un solo lugar.',
  },
  {
    icon: ClipboardList,
    title: 'Órdenes de compra',
    description: 'Borradores, aprobación, envío y seguimiento del estado de cada orden.',
  },
  {
    icon: Package,
    title: 'Insumos y stock',
    description: 'Catálogo, stock mínimo y alertas para reponer a tiempo.',
  },
  {
    icon: Wallet,
    title: 'Facturas y pagos',
    description: 'Cuentas por pagar, pagos parciales y vencimientos bajo control.',
  },
]

const STEPS = [
  'Cargá tus proveedores y el catálogo de insumos.',
  'Generá una orden de compra y aprobala.',
  'Registrá la recepción, parcial o total, y actualizá el stock.',
  'Cargá la factura del proveedor y seguí los pagos.',
]

export default function PurchasingHome() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Compras"
        title="Compras de insumos"
        description="Estamos preparando el módulo para gestionar proveedores, órdenes, recepciones y pagos desde el panel."
        icon={ShoppingCart}
        actions={
          <Badge variant="secondary" className="h-8 px-3">
            Próximamente
          </Badge>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <div
            key={title}
            className="rounded-3xl border border-border/70 bg-card p-5 shadow-sm"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-primary ring-1 ring-inset ring-primary/10">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-semibold tracking-tight">{title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>
        ))}
      </div>

      <DashboardPanel
        title="Cómo va a funcionar"
        description="El flujo completo, de la necesidad de insumo al pago."
        icon={ClipboardList}
      >
        <ol className="space-y-3">
          {STEPS.map((step, index) => (
            <li key={step} className="flex items-start gap-3 text-sm">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {index + 1}
              </span>
              <span className="leading-relaxed text-muted-foreground">{step}</span>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button asChild variant="outline">
            <Link to="/dashboard">
              Volver al dashboard
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </DashboardPanel>
    </div>
  )
}
