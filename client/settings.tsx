import { tr } from "../shared/i18n";
import { useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard, SettingsInput, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import React from "react";
import { View } from "react-native";
import { genuiSettings } from "../shared/settings";
import { useTypography } from "./runtime";
import { Text, TypographyProvider } from "./typography";

/** `canSkipSpawnedAgents` is false on a Paseo too old to deliver instructions when a session opens. */
export function GenUiSettingsScreen({ theme, layout, canSkipSpawnedAgents }: PluginSurfaceProps & { canSkipSpawnedAgents: boolean }) {
  const settings = useSettings(genuiSettings);
  const typography = useTypography(theme, layout.platform);
  const [folders, setFolders] = React.useState<string | null>(null);

  if (settings.status === "loading") {
    return (
      <TypographyProvider value={typography}>
        <View style={{ padding: 16 }}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>{tr("Loading settings…")}</Text>
        </View>
      </TypographyProvider>
    );
  }

  if (settings.status !== "ready") {
    return (
      <TypographyProvider value={typography}>
        <View style={{ padding: 16 }}>
          <Text style={{ color: theme.colors.statusDanger, fontSize: 13 }}>{settings.error}</Text>
        </View>
      </TypographyProvider>
    );
  }

  const { values, revision, save } = settings;

  return (
    <View style={{ gap: 16 }}>
      <SettingsSection title={tr("Agent instructions")}>
        <SettingsCard>
          <SettingsSwitch
            label={tr("Automatically teach new agents Generative UI")}
            hint={tr("Appends the 86-component ```ui and ```app reference to new agents' system prompt on creation.")}
            value={values.autoInstructions}
            onValueChange={(autoInstructions) => {
              void save({ ...values, autoInstructions }, revision);
            }}
          />
          {canSkipSpawnedAgents ? (
            <SettingsSwitch
              label={tr("Skip agents started by other agents")}
              hint={tr("Omits automatic instructions from new child agents. User-facing usage-router handoffs keep the reference. Existing agents are unchanged.")}
              value={values.skipSpawnedAgents}
              onValueChange={(skipSpawnedAgents) => {
                void save({ ...values, skipSpawnedAgents }, revision);
              }}
            />
          ) : null}
          <SettingsSwitch
            label={tr("Ask agents to fix broken blocks")}
            hint={tr("When a reply has ```ui blocks that show as errors, send the agent one follow-up to rewrite them. The follow-up is a new turn, so the chat shows as unread again when it ends.")}
            value={values.autoRepair}
            onValueChange={(autoRepair) => {
              void save({ ...values, autoRepair }, revision);
            }}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={tr("Sidebar")}>
        <SettingsCard>
          <SettingsSwitch
            label={tr("Show Gen-UI Gallery in the sidebar")}
            hint={tr("The gallery stays available as a workspace and Explorer panel when the sidebar item is hidden.")}
            value={values.sidebarItem}
            onValueChange={(sidebarItem) => {
              void save({ ...values, sidebarItem }, revision);
            }}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={tr("Network and web lookups")}>
        <SettingsCard>
          <SettingsSwitch
            label={tr("Web lookups")}
            hint={tr("Lets ImageSearch (Wikimedia Commons), Map (Photon geocoding and OpenStreetMap tiles), and https Image links fetch through the Paseo daemon with private-IP protection and caching.")}
            value={values.webLookups}
            onValueChange={(webLookups) => {
              void save({ ...values, webLookups }, revision);
            }}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={tr("Files")}>
        <SettingsCard>
          <SettingsInput
            label={tr("Extra folders")}
            hint={tr("Comma-separated folders, besides the workspace, thread storage and /tmp, that Load, Snippet and Image can read.")}
            initialValue={values.extraFolders}
            placeholder="~/dev/scratch"
            onChangeText={setFolders}
          />
          <SettingsAction
            label={tr("Apply folder changes")}
            actionLabel={tr("Save")}
            disabled={folders === null || folders === values.extraFolders}
            onPress={() => {
              if (folders !== null) void save({ ...values, extraFolders: folders }, revision);
            }}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}
