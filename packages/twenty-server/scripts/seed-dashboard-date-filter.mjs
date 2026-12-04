import { request } from 'node:http';
import { parseArgs } from 'node:util';
import { v5 } from 'uuid';

const { values } = parseArgs({
  options: {
    'api-url': { type: 'string', default: 'http://127.0.0.1:3000' },
    'workspace-url': { type: 'string', default: 'http://yc.localhost:3001' },
    editor: { type: 'boolean', default: false },
  },
});

const api = new URL(values['api-url']);
const workspace = new URL(values['workspace-url']);

for (const url of [api, workspace]) {
  if (
    url.protocol !== 'http:' ||
    !(
      url.hostname === '127.0.0.1' ||
      url.hostname === 'localhost' ||
      url.hostname.endsWith('.localhost')
    )
  ) {
    throw new Error('Use HTTP URLs on localhost for this development seed.');
  }
}

let token;

const send = (path, query, variables = {}) =>
  new Promise((resolve, reject) => {
    const operation = request(
      new URL(path, api),
      {
        method: 'POST',
        headers: {
          host: workspace.host,
          origin: workspace.origin,
          'content-type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
      },
      (response) => {
        let body = '';

        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          body += chunk;
        });
        response.on('error', reject);
        response.on('end', () => {
          try {
            const result = JSON.parse(body);

            if (result.errors?.length || !result.data) {
              const operationName = query.match(
                /(?:query|mutation)\s+(\w+)/,
              )?.[1];
              throw new Error(
                `${operationName}: ${result.errors?.map(({ message }) => message).join('; ') ?? 'Empty response'}`,
              );
            }

            resolve(result.data);
          } catch (error) {
            reject(error);
          }
        });
      },
    );

    operation.on('error', reject);
    operation.setTimeout(15000, () =>
      operation.destroy(new Error('The local API request timed out.')),
    );
    operation.end(JSON.stringify({ query, variables }));
  });

const { getLoginTokenFromCredentials } = await send(
  '/metadata',
  `
  mutation Login($email: String!, $password: String!, $origin: String!) {
    getLoginTokenFromCredentials(email: $email, password: $password, origin: $origin) {
      loginToken { token }
    }
  }
`,
  {
    email: 'tim@apple.dev',
    password: 'tim@apple.dev',
    origin: workspace.origin,
  },
);

const { getAuthTokensFromLoginToken } = await send(
  '/metadata',
  `
  mutation Session($loginToken: String!, $origin: String!) {
    getAuthTokensFromLoginToken(loginToken: $loginToken, origin: $origin) {
      tokens { accessOrWorkspaceAgnosticToken { token } }
    }
  }
`,
  {
    loginToken: getLoginTokenFromCredentials.loginToken.token,
    origin: workspace.origin,
  },
);

token = getAuthTokensFromLoginToken.tokens.accessOrWorkspaceAgnosticToken.token;

const { currentWorkspace, objects } = await send(
  '/metadata',
  `
  query SeedMetadata {
    currentWorkspace { id featureFlags { key value } }
    objects(paging: { first: 100 }) { edges { node { id nameSingular fieldsList { id name } } } }
  }
`,
);

if (
  !currentWorkspace.featureFlags?.some(
    ({ key, value }) => key === 'IS_DASHBOARD_FILTERS_ENABLED' && value,
  )
) {
  throw new Error(
    `Enable Dashboard filters on workspace ${currentWorkspace.id} before running this seed.`,
  );
}

const opportunity = objects.edges.find(
  ({ node }) => node.nameSingular === 'opportunity',
)?.node;
const fields = Object.fromEntries(
  (opportunity?.fieldsList ?? []).map(({ name, id }) => [name, id]),
);

if (!opportunity || !fields.id || !fields.name || !fields.closeDate) {
  throw new Error(
    'Run the Twenty development seed before creating the sample dashboard.',
  );
}

const title = values.editor
  ? 'Dashboard date filter editor QA'
  : 'Dashboard date filter viewer QA';
const fixtureId = (key) => v5(`${title}:${key}`, currentWorkspace.id);
const dashboardId = fixtureId('dashboard');
const { dashboards } = await send(
  '/graphql',
  `
  query ExistingDashboard($filter: DashboardFilterInput!) {
    dashboards(first: 1, filter: $filter) { edges { node { id title pageLayoutId } } }
  }
`,
  { filter: { id: { eq: dashboardId } } },
);
const dashboard = dashboards.edges[0]?.node;

if (dashboard && dashboard.title !== title) {
  throw new Error(
    'The seed dashboard was renamed. Restore its title before reseeding it.',
  );
}

const seededDashboard =
  dashboard ??
  (
    await send(
      '/graphql',
      `
  mutation CreateDashboard($input: DashboardCreateInput!) {
    createDashboard(data: $input) { id pageLayoutId }
  }
`,
      { input: { id: dashboardId, title, position: 0 } },
    )
  ).createDashboard;
const tabId = fixtureId('pipeline');
const filterGroupId = fixtureId('chart-rules');
const chart = (configurationType, title, column) => ({
  id: fixtureId(title),
  pageLayoutTabId: tabId,
  title,
  type: 'GRAPH',
  objectMetadataId: opportunity.id,
  position: { layoutMode: 'GRID', row: 0, column, rowSpan: 4, columnSpan: 3 },
  configuration: {
    configurationType,
    aggregateFieldMetadataId: fields.id,
    aggregateOperation: 'COUNT',
    ...(configurationType === 'BAR_CHART' ? { layout: 'VERTICAL' } : {}),
    [configurationType === 'PIE_CHART'
      ? 'groupByFieldMetadataId'
      : 'primaryAxisGroupByFieldMetadataId']: fields.name,
    filter: {
      recordFilters: [
        {
          id: fixtureId('chart-name-rule'),
          fieldMetadataId: fields.name,
          operand: 'CONTAINS',
          value: 'Mac',
          recordFilterGroupId: filterGroupId,
        },
      ],
      recordFilterGroups: [{ id: filterGroupId, logicalOperator: 'AND' }],
    },
  },
});

const charts = [
  chart('BAR_CHART', 'Opportunities bar chart', 0),
  chart('LINE_CHART', 'Opportunities line chart', 3),
  chart('PIE_CHART', 'Opportunities pie chart', 6),
];
const filters = [];

if (!values.editor) {
  const { opportunities } = await send(
    '/graphql',
    `
    query SeedOpportunities {
      opportunities(first: 100) { edges { node { name closeDate } } }
    }
  `,
  );
  const months = [
    ...new Set(
      opportunities.edges
        .map(({ node }) => node)
        .filter(
          ({ name, closeDate }) =>
            closeDate && name?.toLowerCase().includes('mac'),
        )
        .map(({ closeDate }) => closeDate.slice(0, 7)),
    ),
  ].sort();

  if (months.length < 2) {
    throw new Error(
      'Run the full Twenty development seed to get opportunities in multiple months.',
    );
  }

  const month = months[0];
  const lastDay = new Date(`${month}-01T00:00:00Z`);

  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  filters.push({
    id: fixtureId('reporting-period'),
    label: 'Reporting period',
    type: 'DATE',
    position: 0,
    defaultValue: {
      operand: 'IS_BETWEEN',
      value: JSON.stringify({
        start: `${month}-01`,
        end: lastDay.toISOString().slice(0, 10),
      }),
    },
    bindings: charts.map(({ id }) => ({
      pageLayoutWidgetId: id,
      fieldMetadataId: fields.closeDate,
    })),
  });
}

const { updatePageLayoutWithTabsAndWidgets: saved } = await send(
  '/metadata',
  `
  mutation SeedLayout($id: String!, $input: UpdatePageLayoutWithTabsInput!) {
    updatePageLayoutWithTabsAndWidgets(id: $id, input: $input) {
      filters { bindings { pageLayoutWidgetId } }
    }
  }
`,
  {
    id: seededDashboard.pageLayoutId,
    input: {
      name: title,
      type: 'DASHBOARD',
      tabs: [
        {
          id: tabId,
          title: 'Pipeline',
          position: 0,
          widgets: [
            ...charts,
            chart('BAR_CHART', 'Unconnected comparison chart', 9),
          ],
        },
      ],
      filters,
    },
  },
);

if (
  saved.filters.length !== filters.length ||
  (filters.length > 0 && saved.filters[0]?.bindings.length !== charts.length)
) {
  throw new Error(
    'The saved dashboard did not contain the expected filter bindings.',
  );
}

console.log(new URL(`/object/dashboard/${seededDashboard.id}`, workspace).href);
