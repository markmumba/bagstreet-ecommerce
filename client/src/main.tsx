import { StrictMode } from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider, createRouter } from "@tanstack/react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@/lib/query-client";
import { AuthProvider } from "@/context/AuthContext";
import { closeOverlays } from "@/lib/overlay-history";
import { pageScroll, phonePageTransition } from "@/lib/phone-motion";
import { onNotificationTap } from "@/lib/push";
import { keepUpToDate } from "@/lib/app-updates";
import { openSavedData } from "@/lib/saved-data";
import "./index.css";

const queryClient = createQueryClient();

// Import the generated route tree
import { routeTree } from "./routeTree.gen";

// Create a new router instance
const router = createRouter({ routeTree, defaultViewTransition: phonePageTransition, ...pageScroll });

onNotificationTap(async (link) => {
	if (await closeOverlays()) router.history.push(link);
});

keepUpToDate({
	onPageChange: (typedIsGone) => router.subscribe("onResolved", ({ pathChanged }) => { if (pathChanged) typedIsGone(); }),
	isSaving: () => queryClient.isMutating() > 0,
});

// Register the router instance for type safety
declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}

const rootElement = document.getElementById("root");

if (!rootElement) {
	throw new Error(
		"Root element not found. Check if it's in your index.html or if the id is correct.",
	);
}

// What was saved on this device goes on screen first, then the fresh data replaces it.
void openSavedData(queryClient).then(() => {
	const root = ReactDOM.createRoot(rootElement);
	root.render(
		<StrictMode>
			<QueryClientProvider client={queryClient}>
				<AuthProvider>
					<RouterProvider router={router} />
				</AuthProvider>
			</QueryClientProvider>
		</StrictMode>,
	);
});
