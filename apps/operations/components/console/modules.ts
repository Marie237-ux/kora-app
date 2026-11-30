import type { IconName } from '../ops/ui';
import type { Operation } from './manifest';

type Text = { fr: string; en: string };
export type Custom =
  | 'dashboard'
  | 'catalogue'
  | 'agreements'
  | 'media'
  | 'content'
  | 'home'
  | 'stock'
  | 'orders'
  | 'preparations'
  | 'missions'
  | 'after-sales'
  | 'requests'
  | 'reviews'
  | 'courier-day';
export type Module = {
  key: string;
  title: Text;
  subtitle: Text;
  icon: IconName;
  /** Paths below /api/v1/ owned by this module; an operation goes to the longest matching prefix. */
  prefixes: string[];
  custom?: Custom;
  /** Catalogue entity edited by the catalogue screen. */
  entity?: 'products' | 'offers' | 'categories' | 'shops' | 'suppliers';
  /** Required permission when the module's own operations carry none (catalogue screens). */
  permission?: string;
};
export type Group = {
  key: string;
  title: Text;
  icon: IconName;
  modules: Module[];
  audience?: 'courier' | 'supplier';
};

const t = (fr: string, en: string): Text => ({ fr, en });
const acc = (area: string) => 'operations/accounting/books/{book}/' + area;
const portal = (area: string) => 'supplier-portal/{supplier}/' + area;

export const groups: Group[] = [
  {
    key: 'pilot',
    title: t('Pilotage', 'Overview'),
    icon: 'dashboard',
    modules: [
      {
        key: 'dashboard',
        title: t('Tableau de bord', 'Dashboard'),
        subtitle: t('Vue d’ensemble de l’activité KORA', 'Overview of KORA activity'),
        icon: 'dashboard',
        prefixes: [],
        custom: 'dashboard',
      },
      {
        key: 'notifications',
        title: t('Notifications', 'Notifications'),
        subtitle: t('Alertes internes de l’équipe', 'Internal team alerts'),
        icon: 'bell',
        prefixes: ['operations/notifications'],
      },
      {
        key: 'system',
        title: t('Système', 'System'),
        subtitle: t(
          'Envois sortants, maintenance, documents privés et IA',
          'Outbox, maintenance, private documents and AI',
        ),
        icon: 'info',
        prefixes: [
          'operations/system',
          'operations/site',
          'operations/documents',
          'operations/ai',
          'operations/ai-suggestions',
        ],
      },
    ],
  },
  {
    key: 'catalogue',
    title: t('Catalogue', 'Catalogue'),
    icon: 'box',
    modules: [
      {
        key: 'products',
        title: t('Catalogue produits', 'Product catalogue'),
        subtitle: t('Gérez les fiches produits et leurs variantes', 'Manage products and variants'),
        icon: 'box',
        prefixes: ['operations/catalogue'],
        custom: 'catalogue',
        entity: 'products',
        permission: 'catalogue.read',
      },
      {
        key: 'offers',
        title: t('Offres', 'Offers'),
        subtitle: t(
          'Prix, disponibilité et boutique de chaque article vendu',
          'Price, availability and shop of each item sold',
        ),
        icon: 'tag',
        prefixes: [],
        custom: 'catalogue',
        entity: 'offers',
        permission: 'catalogue.read',
      },
      {
        key: 'categories',
        title: t('Catégories', 'Categories'),
        subtitle: t('Arborescence et attributs filtrables', 'Tree and filterable attributes'),
        icon: 'layers',
        prefixes: [],
        custom: 'catalogue',
        entity: 'categories',
        permission: 'catalogue.read',
      },
      {
        key: 'shops',
        title: t('Boutiques', 'Shops'),
        subtitle: t('Vitrines publiées sur KORA', 'Shopfronts published on KORA'),
        icon: 'store',
        prefixes: [],
        custom: 'catalogue',
        entity: 'shops',
        permission: 'catalogue.read',
      },
      {
        key: 'agreements',
        title: t('Accords de prix', 'Price agreements'),
        subtitle: t('Conditions d’achat et règles de prix', 'Purchase terms and price rules'),
        icon: 'handshake',
        prefixes: ['operations/pricing'],
        custom: 'agreements',
        permission: 'pricing.read',
      },
      {
        key: 'media',
        title: t('Médiathèque', 'Media library'),
        subtitle: t('Images autorisées pour le site', 'Images cleared for the site'),
        icon: 'image',
        prefixes: ['operations/media'],
        custom: 'media',
        permission: 'media.read',
      },
      {
        key: 'search',
        title: t('Recherche', 'Search'),
        subtitle: t(
          'Synonymes, recherches sans résultat et index photo',
          'Synonyms, missed searches and photo index',
        ),
        icon: 'search',
        prefixes: ['operations/search'],
      },
    ],
  },
  {
    key: 'sales',
    title: t('Ventes', 'Sales'),
    icon: 'cart',
    modules: [
      {
        key: 'orders',
        title: t('Commandes', 'Orders'),
        subtitle: t(
          'Commandes, paiements, incidents et remboursements',
          'Orders, payments, incidents and refunds',
        ),
        icon: 'cart',
        prefixes: [
          'operations/orders',
          'operations/payment-incidents',
          'operations/payments',
          'operations/refunds',
        ],
        custom: 'orders',
      },
      {
        key: 'invoices',
        title: t('Factures et avoirs', 'Invoices'),
        subtitle: t(
          'Documents clients et réglages de facturation',
          'Customer documents and billing settings',
        ),
        icon: 'handshake',
        prefixes: ['operations/customer-documents', 'operations/settings/billing'],
      },
      {
        key: 'promotions',
        title: t('Promotions de livraison', 'Delivery promotions'),
        subtitle: t('Offres de livraison et leur budget', 'Delivery offers and their budget'),
        icon: 'tag',
        prefixes: ['operations/promotions'],
      },
      {
        key: 'quotes',
        title: t('Devis professionnels', 'Business quotes'),
        subtitle: t('Demandes et devis des clients professionnels', 'Business customer quotes'),
        icon: 'clipboard',
        prefixes: ['operations/professional-quotes'],
      },
      {
        key: 'loyalty',
        title: t('Fidélité', 'Loyalty'),
        subtitle: t(
          'Programme, règles des points et comptes clients',
          'Programme, points rules and accounts',
        ),
        icon: 'star',
        prefixes: ['operations/loyalty'],
      },
      {
        key: 'referral',
        title: t('Parrainage', 'Referrals'),
        subtitle: t('Programmes, parrainages et versements', 'Programmes, referrals and payouts'),
        icon: 'handshake',
        prefixes: ['operations/referral'],
      },
      {
        key: 'partners',
        title: t('Partenaires', 'Partners'),
        subtitle: t('Partenaires publiés et candidatures', 'Published partners and applications'),
        icon: 'store',
        prefixes: ['operations/partners', 'operations/partner-applications'],
      },
    ],
  },
  {
    key: 'logistics',
    title: t('Logistique', 'Logistics'),
    icon: 'truck',
    modules: [
      {
        key: 'stock',
        title: t('Stock', 'Stock'),
        subtitle: t(
          'Soldes, mouvements, transferts, inventaires et réservations',
          'Balances, movements, transfers, counts and reservations',
        ),
        icon: 'warehouse',
        prefixes: ['operations/inventory', 'operations/settings/inventory'],
        custom: 'stock',
      },
      {
        key: 'preparations',
        title: t('Préparation', 'Preparation'),
        subtitle: t('Commandes payées à préparer en entrepôt', 'Paid orders to prepare'),
        icon: 'clipboard',
        prefixes: ['operations/preparations', 'operations/preparation-anomalies'],
        custom: 'preparations',
      },
      {
        key: 'missions',
        title: t('Livraisons', 'Deliveries'),
        subtitle: t('Missions, livreurs et tournées', 'Missions, couriers and rounds'),
        icon: 'truck',
        prefixes: ['operations/missions', 'operations/couriers', 'operations/rounds'],
        custom: 'missions',
      },
      {
        key: 'delivery',
        title: t('Zones et créneaux', 'Zones and slots'),
        subtitle: t(
          'Zones, grilles, créneaux, points de retrait et expéditions',
          'Zones, grids, slots, pickup points and shipping',
        ),
        icon: 'layers',
        prefixes: ['operations/delivery'],
      },
      {
        key: 'collections',
        title: t('Collectes fournisseur', 'Supplier pickups'),
        subtitle: t(
          'Enlèvements de marchandise chez les fournisseurs',
          'Goods picked up at suppliers',
        ),
        icon: 'box',
        prefixes: ['operations/collections'],
      },
      {
        key: 'after-sales',
        title: t('Service après-vente', 'After-sales'),
        subtitle: t(
          'Réclamations, retours, réparations et déplacements',
          'Claims, returns, repairs and trips',
        ),
        icon: 'lifebuoy',
        prefixes: [
          'operations/after-sales',
          'operations/after-sales-repairs',
          'operations/after-sales-returns',
          'operations/after-sales-supplier-returns',
          'operations/after-sales-trips',
        ],
        custom: 'after-sales',
      },
    ],
  },
  {
    key: 'purchasing',
    title: t('Achats', 'Purchasing'),
    icon: 'factory',
    modules: [
      {
        key: 'suppliers',
        title: t('Fournisseurs', 'Suppliers'),
        subtitle: t(
          'Fiches, relevés, accès au portail et équipes',
          'Records, statements, portal access and teams',
        ),
        icon: 'factory',
        prefixes: [
          'operations/suppliers',
          'operations/supplier-portal',
          'operations/supplier-invitations',
          'operations/supplier-members',
        ],
        custom: 'catalogue',
        entity: 'suppliers',
        permission: 'purchases.read',
      },
      {
        key: 'contracts',
        title: t('Contrats', 'Contracts'),
        subtitle: t(
          'Contrats d’approvisionnement et leurs versions',
          'Supply contracts and versions',
        ),
        icon: 'handshake',
        prefixes: ['operations/contracts'],
      },
      {
        key: 'purchases',
        title: t('Achats et réceptions', 'Purchases'),
        subtitle: t(
          'Bons de commande, réceptions, factures d’achat et affectations',
          'Purchase orders, receipts, invoices and allocations',
        ),
        icon: 'cart',
        prefixes: [
          'operations/purchases',
          'operations/purchase-orders',
          'operations/purchase-invoices',
          'operations/purchase-allocations',
          'operations/receipt-lines',
          'operations/receipt-allocations',
        ],
      },
      {
        key: 'availability',
        title: t('Disponibilités', 'Availability'),
        subtitle: t(
          'Disponibilités déclarées et réservations chez les fournisseurs',
          'Declared availability and supplier reservations',
        ),
        icon: 'clock',
        prefixes: [
          'operations/supplier-availability',
          'operations/supplier-availability-declarations',
          'operations/supplier-reservations',
        ],
      },
      {
        key: 'payables',
        title: t('Échéances et paiements', 'Payables'),
        subtitle: t(
          'Dettes, échéancier, paiements, avoirs et comptes de trésorerie',
          'Debts, schedule, payments, credits and accounts',
        ),
        icon: 'wallet',
        prefixes: [
          'operations/payables',
          'operations/supplier-payments',
          'operations/supplier-credits',
          'operations/treasury',
          'operations/settings/payable-reminders',
        ],
      },
      {
        key: 'supplier-offers',
        title: t('Offres aux fournisseurs', 'Supplier plans'),
        subtitle: t(
          'Formules, abonnements, facturation et propositions',
          'Plans, subscriptions, billing and proposals',
        ),
        icon: 'tag',
        prefixes: [
          'operations/supplier-offers',
          'operations/supplier-plans',
          'operations/supplier-subscriptions',
          'operations/supplier-billing-requests',
          'operations/supplier-proposals',
        ],
      },
    ],
  },
  {
    key: 'finance',
    title: t('Finance', 'Finance'),
    icon: 'wallet',
    modules: [
      {
        key: 'accounting-entries',
        title: t('Écritures', 'Entries'),
        subtitle: t(
          'Journaux, exercices, périodes et écritures',
          'Journals, years, periods and entries',
        ),
        icon: 'handshake',
        prefixes: [acc('entries'), acc('journals'), acc('years'), acc('periods')],
      },
      {
        key: 'accounting-treasury',
        title: t('Trésorerie', 'Treasury'),
        subtitle: t(
          'Relevés, rapprochements, constats, financements et retraits',
          'Statements, matching, observations, financing and withdrawals',
        ),
        icon: 'wallet',
        prefixes: [acc('treasury')],
      },
      {
        key: 'accounting-expenses',
        title: t('Dépenses', 'Expenses'),
        subtitle: t('Dépenses engagées et leurs paiements', 'Committed expenses and payments'),
        icon: 'cart',
        prefixes: [acc('expenses'), acc('expense-summary')],
      },
      {
        key: 'accounting-lettering',
        title: t('Lettrage', 'Lettering'),
        subtitle: t('Rapprochement des écritures entre elles', 'Matching entries together'),
        icon: 'check',
        prefixes: [acc('letterings'), acc('lettering-items')],
      },
      {
        key: 'accounting-reports',
        title: t('États et exports', 'Reports'),
        subtitle: t(
          'Balance, états financiers, couverture et exports',
          'Trial balance, statements, coverage and exports',
        ),
        icon: 'clipboard',
        prefixes: [acc('reports'), acc('statements'), acc('exports'), acc('coverage')],
      },
      {
        key: 'accounting-setup',
        title: t('Plan et paramétrage', 'Setup'),
        subtitle: t(
          'Livres, plan comptable, correspondances, sources et capture',
          'Books, chart, mappings, sources and capture',
        ),
        icon: 'layers',
        prefixes: [
          'operations/accounting',
          acc('chart'),
          acc('mappings'),
          acc('sources'),
          acc('capture-settings'),
          acc('capture-events'),
          acc('statement-layouts'),
        ],
      },
      {
        key: 'margins',
        title: t('Marges', 'Margins'),
        subtitle: t(
          'Marge de contribution par commande, produit, boutique ou campagne',
          'Contribution margin by order, product, shop or campaign',
        ),
        icon: 'arrowUp',
        prefixes: ['operations/finance'],
      },
    ],
  },
  {
    key: 'customers',
    title: t('Clients', 'Customers'),
    icon: 'inbox',
    modules: [
      {
        key: 'requests',
        title: t('Demandes de produits', 'Product requests'),
        subtitle: t('Produits recherchés par les clients', 'Products customers are looking for'),
        icon: 'inbox',
        prefixes: [
          'operations/product-requests',
          'operations/product-request-groups',
          'operations/product-request-metrics',
        ],
        custom: 'requests',
      },
      {
        key: 'conversations',
        title: t('Messagerie', 'Messages'),
        subtitle: t(
          'Conversations clients et réponses rapides',
          'Customer conversations and quick replies',
        ),
        icon: 'inbox',
        prefixes: ['operations/conversations', 'operations/quick-replies'],
      },
      {
        key: 'reviews',
        title: t('Avis clients', 'Customer reviews'),
        subtitle: t(
          'Modération des avis, photos et signalements',
          'Reviews, photos and reports moderation',
        ),
        icon: 'star',
        prefixes: ['operations/reviews', 'operations/review-reports'],
        custom: 'reviews',
      },
    ],
  },
  {
    key: 'site',
    title: t('Site', 'Site'),
    icon: 'slides',
    modules: [
      {
        key: 'content',
        title: t('Carrousel', 'Carousel'),
        subtitle: t('Scènes de la page d’accueil', 'Home page scenes'),
        icon: 'slides',
        prefixes: ['operations/content'],
        custom: 'content',
        permission: 'content.read',
      },
      {
        key: 'home',
        title: t('Pages du site', 'Site pages'),
        subtitle: t('Contenus éditoriaux de la boutique', 'Storefront editorial content'),
        icon: 'home',
        prefixes: [],
        custom: 'home',
        permission: 'content.read',
      },
      {
        key: 'cms',
        title: t('CMS et légal', 'CMS and legal'),
        subtitle: t(
          'Documents, versions, campagnes et conditions légales',
          'Documents, versions, campaigns and legal terms',
        ),
        icon: 'handshake',
        prefixes: ['operations/cms'],
      },
    ],
  },
  {
    key: 'courier',
    audience: 'courier',
    title: t('Espace livreur', 'Courier'),
    icon: 'truck',
    modules: [
      {
        key: 'courier-day',
        title: t('Ma journée', 'My day'),
        subtitle: t('Étapes numérotées de la tournée du jour', 'Numbered steps of today’s round'),
        icon: 'clock',
        prefixes: ['courier/day'],
        custom: 'courier-day',
      },
      {
        key: 'courier-missions',
        title: t('Mes livraisons', 'My deliveries'),
        subtitle: t(
          'Missions affectées, enlèvement et remise',
          'Assigned missions, pickup and handover',
        ),
        icon: 'truck',
        prefixes: ['courier/missions'],
      },
      {
        key: 'courier-collections',
        title: t('Mes collectes', 'My pickups'),
        subtitle: t('Collectes en boutique et dépôt', 'Shop pickups and drop-off'),
        icon: 'box',
        prefixes: ['courier/collections'],
      },
      {
        key: 'courier-trips',
        title: t('Déplacements SAV', 'After-sales trips'),
        subtitle: t('Reprises et échanges chez les clients', 'Returns and exchanges at customers'),
        icon: 'lifebuoy',
        prefixes: ['courier/trips'],
      },
    ],
  },
  {
    key: 'supplier',
    audience: 'supplier',
    title: t('Portail fournisseur', 'Supplier portal'),
    icon: 'factory',
    modules: [
      {
        key: 'portal-home',
        title: t('Accueil fournisseur', 'Supplier home'),
        subtitle: t(
          'Vos comptes fournisseur et leur synthèse',
          'Your supplier accounts and summary',
        ),
        icon: 'home',
        prefixes: ['supplier-portal', 'supplier-invitations'],
      },
      {
        key: 'portal-offers',
        title: t('Mes offres', 'My offers'),
        subtitle: t('Offres proposées sur KORA et propositions', 'Offers on KORA and proposals'),
        icon: 'tag',
        prefixes: [portal('offers'), portal('proposals')],
      },
      {
        key: 'portal-orders',
        title: t('Commandes et collectes', 'Orders and pickups'),
        subtitle: t(
          'Bons de commande KORA et collectes prévues',
          'KORA purchase orders and pickups',
        ),
        icon: 'cart',
        prefixes: [portal('purchases'), portal('collections')],
      },
      {
        key: 'portal-money',
        title: t('Relevé et abonnement', 'Statement and plan'),
        subtitle: t(
          'Relevé de compte, formules et abonnement',
          'Account statement, plans and subscription',
        ),
        icon: 'wallet',
        prefixes: [portal('statement'), portal('plans'), portal('subscriptions')],
      },
      {
        key: 'portal-docs',
        title: t('Contrats et documents', 'Contracts and documents'),
        subtitle: t(
          'Contrats, documents partagés et garanties',
          'Contracts, shared documents and warranties',
        ),
        icon: 'handshake',
        prefixes: [portal('contracts'), portal('documents'), portal('warranties')],
      },
    ],
  },
];

export const modules = groups.flatMap((g) => g.modules);

/** Each operation belongs to the module whose prefix is the longest match. */
export function assign(operations: Operation[]) {
  const owner = new Map<string, Operation[]>();
  const orphans: Operation[] = [];
  for (const op of operations) {
    const path = op.path.replace(/^\/api\/v1\//, '');
    let best: Module | null = null,
      length = -1;
    for (const m of modules)
      for (const p of m.prefixes)
        if ((path === p || path.startsWith(p + '/')) && p.length > length) {
          best = m;
          length = p.length;
        }
    if (!best) orphans.push(op);
    else owner.set(best.key, [...(owner.get(best.key) ?? []), op]);
  }
  return { owner, orphans };
}
