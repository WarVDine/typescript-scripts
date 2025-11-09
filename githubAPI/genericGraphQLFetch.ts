interface GenericGraphQLFetchArguments {
    endpointURL: string;
    query: string;
    variables?: Record<string, unknown>;
    githubToken: string;
}

export const genericGraphQLFetch = async <T>({
    endpointURL,
    query,
    variables,
    githubToken,
}: GenericGraphQLFetchArguments): Promise<T> => {
    const res = await fetch(endpointURL, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${githubToken}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`GraphQL error: ${res.status} ${text}`);
    }
    const json = await res.json();
    if (json.errors) throw new Error(JSON.stringify(json.errors, null, 2));
    return json.data as T;
};
