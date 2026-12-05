import { ChevronRight, MessageCircle, GitCompareArrows, HeartHandshake, PackageSearch, ScanLine, Sprout } from 'lucide-react'
import { Link } from 'react-router-dom'
import './home-club.css'
import { FloraAssistant } from '../components/flora/FloraAssistant'
import { HomeActionCard } from '../components/products/HomeActionCard'

const actions = [
  { title: 'Quero escolher uma planta', description: 'Me ajude a encontrar a planta ideal.', to: '/escolher', icon: Sprout, tone: 'soft' as const },
  { title: 'Quero comparar plantas', description: 'Compare plantas e descubra quais combinam.', to: '/comparar', icon: GitCompareArrows, tone: 'purple' as const },
  { title: 'Já escolhi minha planta', description: 'Veja os itens ideais para cuidar dela.', to: '/categorias', icon: PackageSearch, tone: 'yellow' as const },
  { title: 'Preciso de ajuda com cuidados', description: 'Dicas para manter suas plantas saudáveis.', to: '/cuidados', icon: HeartHandshake, tone: 'green' as const },
]

export function HomePage() {
  return (
    <div className="home-page home-page--club">
      <HomeActionCard title="Escanear produto" description="Aponte o código de barras ou QR Code para consultar informações sobre o produto." to="/scanner" icon={ScanLine} tone="soft" variant="scanner" />
      <p className="flora-greeting">Olá! Eu sou a <span>Flora</span></p>
      <section className="home-layout home-layout--centered" aria-label="Como a Flora pode ajudar">
        <div className="home-action-column">
          {actions.slice(0, 2).map(action => <HomeActionCard key={action.to} {...action} />)}
        </div>
        <FloraAssistant showGreeting={false} />
        <div className="home-action-column">
          {actions.slice(2).map(action => <HomeActionCard key={action.to} {...action} />)}
        </div>
      </section>
      <Link to="/clube" className="home-club-banner">
        <MessageCircle aria-hidden="true" />
        <span><strong>Cadastre seu WhatsApp e receba ofertas exclusivas!</strong><small>Descontos, novidades e workshops.</small></span>
        <ChevronRight aria-hidden="true" />
      </Link>
    </div>
  )
}
