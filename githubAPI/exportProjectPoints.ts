/**
 * Usage:
 *   GITHUB_TOKEN=ghp_xxx \
 *   ORG=my-org \
 *   PROJECT_NUMBER=1 \
 *   npx ts-node exportProjectPoints.ts
 * Optional:
 *   POINTS_FIELD=Points DONE_OPTION=Done
 *   USER=my-username   # if not org
 * Requires: node >= 18, `npm i -D tsx @types/node`
 */

import fs from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { genericGraphQLFetch } from "./genericGraphQLFetch";

const {
    GITHUB_TOKEN,
    ORG = "Lost-Our-Box",
    USER,
    PROJECT_NUMBER = 11,
    POINTS_FIELD = "Point value",
    DONE_OPTION = "Done",
} = process.env;

const endpoint = "https://api.github.com/graphql";

// ----------------------------------------------------
// GraphQL definitions
// ----------------------------------------------------

const GET_PROJECT_ID = fs.readFileSync(__dirname + "/queries/GET_PROJECT_ID.graphql", "utf-8");
const GET_FIELDS = fs.readFileSync(__dirname + "/queries/GET_FIELDS.graphql", "utf-8");
const GET_ITEMS = fs.readFileSync(__dirname + "/queries/GET_ITEMS.graphql", "utf-8");

// ----------------------------------------------------
// Types
// ----------------------------------------------------

interface PageInfo {
    hasNextPage: boolean;
    endCursor: string | null;
}

interface AssigneeNode {
    login: string;
}

interface ContentBase {
    __typename: string;
    title?: string;
    url?: string;
    assignees?: { nodes: AssigneeNode[] };
    closed?: boolean;
}

interface FieldNode {
    __typename: string;
    field?: { id: string; name: string };
    number?: number;
    name?: string;
    optionId?: string;
}

interface ProjectItem {
    id: string;
    content?: ContentBase;
    fieldValues: { nodes: FieldNode[] };
}

interface FieldDef {
    __typename: string;
    id: string;
    name: string;
    dataType?: string;
    options?: { id: string; name: string }[];
}

// ----------------------------------------------------
// Helpers
// ----------------------------------------------------

function pickField(fields: FieldDef[], name: string, typename?: string): FieldDef | undefined {
    return fields.find((f) => f.name === name && (!typename || f.__typename === typename));
}

function getFieldValue(item: ProjectItem, fieldId: string, expectedKind: string): FieldNode | null {
    return item.fieldValues.nodes.find((v) => v.__typename === expectedKind && v.field?.id === fieldId) || null;
}

// ----------------------------------------------------
// Main logic
// ----------------------------------------------------

const exportProjectPoints = async () => {
    if (!GITHUB_TOKEN) {
        console.error("GITHUB_TOKEN is required");
        process.exit(1);
    }
    if (!PROJECT_NUMBER) {
        console.error("PROJECT_NUMBER is required");
        process.exit(1);
    }
    if (!ORG && !USER) {
        console.error("Either ORG or USER must be set");
        process.exit(1);
    }

    const owner = ORG || USER!;
    const isOrg = Boolean(ORG);
    const projectNumber = Number(PROJECT_NUMBER);

    // 1. Get project id
    const projRes = await genericGraphQLFetch<{
        org?: { projectV2: { id: string; title: string } };
        user?: { projectV2: { id: string; title: string } };
    }>({
        githubToken: GITHUB_TOKEN,
        endpointURL: endpoint,
        query: GET_PROJECT_ID,
        variables: { owner, number: projectNumber, isOrg },
    });
    const project = isOrg ? projRes.org?.projectV2 : projRes.user?.projectV2;
    if (!project) {
        console.error("Project not found");
        process.exit(1);
    }

    const projectId = project.id;

    // 2. Get fields
    const fieldsRes = await genericGraphQLFetch<{
        node: { fields: { nodes: FieldDef[] } };
    }>({
        githubToken: GITHUB_TOKEN,
        endpointURL: endpoint,
        query: GET_FIELDS,
        variables: {
            id: projectId,
        },
    });
    const fields = fieldsRes.node.fields.nodes;

    const pointsField = pickField(fields, POINTS_FIELD, "ProjectV2SingleSelectField");
    if (!pointsField) {
        console.error(`Field "${POINTS_FIELD}" not found`);
        process.exit(1);
    }

    const statusField = fields.find(
        (f) => f.__typename === "ProjectV2SingleSelectField" && f.name.toLowerCase() === "status"
    );

    // 3. Get items (paginated)
    const items: ProjectItem[] = [];
    let after: string | null = null;

    while (true) {
        const data: {
            node: {
                items: { nodes: ProjectItem[]; pageInfo: PageInfo };
            };
        } = await genericGraphQLFetch<{
            node: {
                items: { nodes: ProjectItem[]; pageInfo: PageInfo };
            };
        }>({
            githubToken: GITHUB_TOKEN,
            endpointURL: endpoint,
            query: GET_ITEMS,
            variables: { id: projectId, after },
        });

        const page = data.node.items;
        items.push(...page.nodes);
        if (!page.pageInfo.hasNextPage) break;
        after = page.pageInfo.endCursor;
        await sleep(80);
    }

    // 4. Normalize
    type Row = {
        url: string;
        title: string;
        assignees: string[];
        points: number;
        status: string;
        completed: boolean;
    };

    const rows: Row[] = items.map((it) => {
        const content = it.content || ({} as ContentBase);
        const pointsVal = getFieldValue(it, pointsField.id, "ProjectV2ItemFieldSingleSelectValue");
        const statusVal = statusField ? getFieldValue(it, statusField.id, "ProjectV2ItemFieldSingleSelectValue") : null;

        const points = Number(pointsVal?.name ?? 0);
        const assignees = content.assignees?.nodes?.map((a) => a.login) ?? [];

        return {
            url: content.url ?? "",
            title: content.title ?? "",
            assignees,
            points,
            status: statusVal?.name ?? (content.closed ? "Closed" : "Open"),
            completed: statusVal?.name === DONE_OPTION,
        };
    });

    // 5. Export CSV
    const header = ["url", "title", "assignees", "points", "status", "completed"].join(",");
    const csvLines = rows.map((r) =>
        [
            r.url,
            JSON.stringify(r.title),
            JSON.stringify(r.assignees.join("|")),
            r.points,
            r.status,
            r.completed ? "true" : "false",
        ].join(",")
    );

    fs.writeFileSync("project_export.csv", [header, ...csvLines].join("\n"));

    // 6. Totals
    const completedRows = rows.filter((r) => r.completed);
    const denominator = completedRows.reduce((sum, r) => sum + r.points, 0);

    const unassignedTaskTitles = [];
    const perUser = new Map<string, number>();
    for (const r of completedRows) {
        if (r.assignees.length === 0) {
            unassignedTaskTitles.push(r.title);
        }

        const weight = r.assignees.length > 0 ? 1 / r.assignees.length : 1;
        const credit = r.points * weight;
        const targets = r.assignees.length ? r.assignees : ["(unassigned)"];
        for (const who of targets) {
            perUser.set(who, (perUser.get(who) || 0) + credit);
        }
    }

    console.log(`\n=== ${project.title} ===`);
    console.log(`Completed tasks: ${completedRows.length}`);
    console.log(`Total points (denominator): ${denominator.toFixed(2)}\n`);

    console.table(
        [...perUser.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([user, pts]) => ({
                user,
                points: pts.toFixed(2),
                pct: denominator > 0 ? ((pts / denominator) * 100).toFixed(2) + "%" : "0%",
            }))
    );
    unassignedTaskTitles.forEach((title) => {
        console.log(`Unassigned completed task: ${title}`);
    });

    console.log("\nCSV exported as project_export.csv");
};

// ts-node sometimes runs modules in a way where `require.main === module` is false.
// Treat ts-node runner as a request to run the script as main as well.
const isRunByTsNode = /ts-node/.test(process.argv[1] || "");
if (require.main === module || isRunByTsNode) {
    console.log("Fetching project data from GitHub...");
    exportProjectPoints().catch((err) => {
        console.error(err);
        process.exit(1);
    });
}
