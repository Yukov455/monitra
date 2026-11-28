import { Outlet } from 'react-router-dom'
import { LayoutProvider } from '../context/LayoutContext'
import { PermissionsProvider } from '../context/PermissionsContext'
import { RacksProvider } from '../context/RacksContext'
import { AppFooter } from './AppFooter'
import { DemoProductTour } from './demo/DemoProductTour'
import { Sidebar, SidebarSpacer } from './Sidebar'
import { TopBar } from './TopBar'

export function AppLayout() {
  return (
    <LayoutProvider>
      <PermissionsProvider>
        <RacksProvider>
          <div className="flex min-h-screen bg-[var(--cabinet-bg)] text-[var(--cabinet-ink)]">
            <Sidebar />
            <SidebarSpacer />
            <div className="flex min-h-screen min-w-0 flex-1 flex-col bg-[var(--cabinet-bg)]">
              <TopBar />
              <main className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8">
                <Outlet />
              </main>
              <AppFooter className="border-[var(--cabinet-line)] text-[var(--cabinet-muted)] [&_a]:hover:text-[var(--cabinet-accent)]" />
            </div>
          </div>
          <DemoProductTour />
        </RacksProvider>
      </PermissionsProvider>
    </LayoutProvider>
  )
}
