import { getLocale, tr } from "../shared/i18n";
import { GALLERY_RU, type ComponentGuide } from "../shared/gallery-ru";
import type { PluginTheme } from "@getpaseo/plugin";
import {
  useRpc,
  useSettings,
  type PluginScreenProps,
  type PluginSidebarItemProps,
  type PluginWorkspacePanelProps,
} from "@getpaseo/plugin/client";
import { Icon, useToast } from "@getpaseo/plugin/client/react-native";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { ScrollView } from "./host-scroll";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { COMPONENTS, componentSignature, type ComponentGroup, type ComponentName } from "../shared/core/catalog";

const COMPONENT_COUNT = Object.keys(COMPONENTS).length;
import { componentsIn, GALLERY_GROUPS, searchComponents } from "../shared/logic/gallery-search";
import { galleryGetRpc, galleryListRpc } from "../shared/rpc";
import { genuiSettings } from "../shared/settings";
import { SpecBlockView } from "./live-ui";
import { useTypography, type UiRuntime } from "./runtime";
import { Text, TextInput, TypographyProvider } from "./typography";

const PLAYGROUND_SPEC = `$seats = 12
$plan = "Pro"
price = $plan == "Pro" ? 29 : 12
Card("Interactive Pricing Calculator", [
  Row([Choice($plan, ["Basic", "Pro"]), Slider($seats, 1, 50, label: "Seats")]),
  Row([
    Metric("Per seat", "$" + fmt(price)),
    Metric("Monthly total", "$" + fmt(price * $seats), tone: "good")
  ]),
  Button("Select " + $plan + " (" + $seats + " seats)", Send("Selected " + $plan + " with " + $seats + " seats"), variant: "primary")
])`;

const PLAYGROUND_SPEC_RU = `$seats = 12
$plan = "Про"
price = $plan == "Про" ? 29 : 12
Card("Калькулятор тарифа", [
  Row([Choice($plan, ["Базовый", "Про"]), Slider($seats, 1, 50, label: "Мест")]),
  Row([
    Metric("За место", "$" + fmt(price)),
    Metric("Итого в месяц", "$" + fmt(price * $seats), tone: "good")
  ]),
  Button("Выбрать «" + $plan + "», мест: " + $seats, Send("Выбираю «" + $plan + "», мест: " + $seats), variant: "primary")
])`;

/** The Russian explanation of a component; null when the gallery is in English. */
function guideFor(name: ComponentName): ComponentGuide | null {
  return getLocale() === "ru" ? GALLERY_RU[name] : null;
}

function searchText(name: ComponentName): string {
  const guide = guideFor(name);
  return guide ? `${tr(COMPONENTS[name].group)} ${guide.title} ${guide.what} ${guide.when}` : "";
}

function isComponent(name: string): name is ComponentName {
  return Object.hasOwn(COMPONENTS, name);
}

function componentOfFile(file: string): ComponentName | null {
  const prefix = file.replace(/\.ui$/, "").split("-")[0] ?? "";
  return isComponent(prefix) ? prefix : null;
}

export function GallerySidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  const settings = useSettings(genuiSettings);
  if (settings.status === "ready" && !settings.values.sidebarItem) return null;
  return (
    <SidebarRow
      icon="LayoutGrid"
      label={tr("Gen-UI Gallery")}
      active={currentScreen?.screenId === "gallery"}
      onPress={() => openScreen({ screenId: "gallery" })}
    />
  );
}

export function GalleryScreen(
  props: PluginScreenProps & { playAudio: UiRuntime["playAudio"] },
) {
  return (
    <GalleryBody
      theme={props.theme}
      compact={props.layout.compact}
      platform={props.layout.platform}
      playAudio={props.playAudio}
      initialComponent={props.params.component ?? null}
    />
  );
}

export function GalleryWorkspacePanel(
  props: PluginWorkspacePanelProps & { playAudio: UiRuntime["playAudio"] },
) {
  return (
    <GalleryBody
      theme={props.theme}
      compact={props.layout.compact}
      platform={props.layout.platform}
      playAudio={props.playAudio}
      initialComponent={null}
    />
  );
}

function GalleryBody({
  theme,
  compact,
  platform,
  playAudio,
  initialComponent,
}: {
  theme: PluginTheme;
  compact: boolean;
  platform: "ios" | "android" | "web";
  playAudio: UiRuntime["playAudio"];
  initialComponent: string | null;
}) {
  const listGallery = useRpc(galleryListRpc);
  const typography = useTypography(theme, platform);
  const monoFont = typography.monoFont;
  const [files, setFiles] = useState<string[]>([]);
  const [activeGroup, setActiveGroup] = useState<ComponentGroup>("Layout");
  const [selectedComponent, setSelectedComponent] = useState<ComponentName | null>(
    initialComponent && isComponent(initialComponent) ? initialComponent : null,
  );
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"browse" | "playground">("browse");
  const [playgroundCode, setPlaygroundCode] = useState(() => (getLocale() === "ru" ? PLAYGROUND_SPEC_RU : PLAYGROUND_SPEC));

  useEffect(() => {
    let live = true;
    void listGallery({}).then((res) => {
      if (live) setFiles(res.names);
    });
    return () => {
      live = false;
    };
  }, [listGallery]);

  const byComponent = useMemo(() => {
    const map = new Map<ComponentName, string[]>();
    for (const f of files) {
      const comp = componentOfFile(f);
      if (!comp) continue;
      map.set(comp, [...(map.get(comp) ?? []), f]);
    }
    return map;
  }, [files]);

  const searchResults = useMemo(() => {
    if (!query.trim()) return null;
    return searchComponents(query, byComponent, searchText).map((m) => m.name);
  }, [byComponent, query]);

  const visibleComponents: ComponentName[] = useMemo(() => {
    if (selectedComponent) return [selectedComponent];
    if (searchResults) return searchResults;
    return componentsIn(activeGroup);
  }, [activeGroup, searchResults, selectedComponent]);

  const toast = useToast();
  const sendPreview = useCallback(
    async (msg: string) => {
      toast.show(tr("Would send: {text}", { text: msg }), { variant: "info" });
    },
    [toast],
  );

  return (
    <TypographyProvider value={typography}>
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
        contentContainerStyle={{
          padding: compact ? 14 : 24,
          gap: 16,
          maxWidth: 960,
          width: "100%",
          alignSelf: "center",
        }}
      >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={{ color: theme.colors.foreground, fontSize: compact ? 18 : 22, fontWeight: "700" }}>
            {tr("Generative UI Gallery")}
          </Text>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5 }}>
            {tr("{n} components in 10 groups · {files} live examples", { n: COMPONENT_COUNT, files: files.length })}
          </Text>
        </View>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {(["browse", "playground"] as const).map((tab) => {
            const active = mode === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => setMode(tab)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 8,
                  backgroundColor: active ? theme.colors.accent : theme.colors.surface1,
                }}
              >
                <Text
                  style={{
                    color: active ? theme.colors.accentForeground : theme.colors.foreground,
                    fontSize: 12.5,
                    fontWeight: "600",
                    textTransform: "capitalize",
                  }}
                >
                  {tr(tab)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13, lineHeight: 19 }}>
        {tr("The agent writes a short ui block in its reply and the plugin draws it in the chat as live controls. Below is every component it can use. Press Source under an example to see what the agent wrote. Buttons here send nothing.")}
      </Text>

      {mode === "playground" ? (
        <View style={{ gap: 12 }}>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12.5 }}>
            {tr("Edit the ```ui spec below and interact with the live preview:")}
          </Text>
          <TextInput
            multiline
            value={playgroundCode}
            onChangeText={setPlaygroundCode}
            style={{
              minHeight: 160,
              borderRadius: 10,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface1,
              color: theme.colors.foreground,
              fontFamily: monoFont,
              fontSize: 12.5,
              padding: 12,
              textAlignVertical: "top",
            }}
          />
          <SpecBlockView
            code={playgroundCode}
            complete={true}
            stateKey="paseo.genui.playground"
            scope="gallery"
            send={sendPreview}
            openFile={null}
            playAudio={playAudio}
            theme={theme}
            compact={compact}
            platform={platform}
          />
        </View>
      ) : (
        <>
          <View style={{ gap: 10 }}>
            <TextInput
              value={query}
              onChangeText={(txt) => {
                setQuery(txt);
                if (txt.trim()) setSelectedComponent(null);
              }}
              placeholder={tr("Search {n} components (e.g. Chart, Diagram, Map, Decision, Kanban)…", { n: COMPONENT_COUNT })}
              placeholderTextColor={theme.colors.foregroundMuted}
              style={{
                borderRadius: 8,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface1,
                color: theme.colors.foreground,
                paddingHorizontal: 12,
                paddingVertical: 8,
                fontSize: 13,
              }}
            />

            <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {GALLERY_GROUPS.map((group) => {
                  const active = !selectedComponent && !query.trim() && activeGroup === group;
                  return (
                    <Pressable
                      key={group}
                      onPress={() => {
                        setActiveGroup(group);
                        setSelectedComponent(null);
                        setQuery("");
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: active ? theme.colors.accent : theme.colors.surface1,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: active ? theme.colors.foregroundMuted : theme.colors.border,
                      }}
                    >
                      <Text
                        style={{
                          color: active ? theme.colors.accentForeground : theme.colors.foreground,
                          fontSize: 12,
                          fontWeight: active ? "600" : "400",
                        }}
                      >
                        {tr(group)} ({componentsIn(group).length})
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {componentsIn(activeGroup).map((comp) => {
                const active = selectedComponent === comp;
                return (
                  <Pressable
                    key={comp}
                    onPress={() => setSelectedComponent(active ? null : comp)}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 6,
                      backgroundColor: active ? theme.colors.surface2 : "transparent",
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: active ? theme.colors.foregroundMuted : theme.colors.border,
                    }}
                  >
                    <Text
                      style={{
                        color: active ? theme.colors.foreground : theme.colors.foregroundMuted,
                        fontSize: 11.5,
                        fontFamily: monoFont,
                      }}
                    >
                      {comp}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 20 }}>
            {visibleComponents.map((comp) => (
              <GalleryComponentSection
                key={comp}
                name={comp}
                files={byComponent.get(comp) ?? []}
                theme={theme}
                monoFont={monoFont}
                compact={compact}
                platform={platform}
                playAudio={playAudio}
                send={sendPreview}
              />
            ))}
          </View>
        </>
      )}
      </ScrollView>
    </TypographyProvider>
  );
}

function GalleryComponentSection({
  name,
  files,
  theme,
  monoFont,
  compact,
  platform,
  playAudio,
  send,
}: {
  name: ComponentName;
  files: readonly string[];
  theme: PluginTheme;
  monoFont: string;
  compact: boolean;
  platform: "ios" | "android" | "web";
  playAudio: UiRuntime["playAudio"];
  send(text: string): Promise<void>;
}) {
  const [expandedAll, setExpandedAll] = useState(false);
  const guide = guideFor(name);
  const shownFiles = expandedAll ? files : files.slice(0, 1);

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: theme.colors.foreground, fontSize: 15, fontWeight: "700" }}>
            {guide ? `${name} · ${guide.title}` : name}
          </Text>
          {guide ? (
            <Text selectable style={{ color: theme.colors.foreground, fontSize: 13, lineHeight: 19 }}>
              {guide.what} <Text style={{ color: theme.colors.foregroundMuted }}>Когда нужен: {guide.when}</Text>
            </Text>
          ) : null}
          <Text
            selectable
            style={{ color: theme.colors.foregroundMuted, fontSize: 11.5, fontFamily: monoFont }}
          >
            {componentSignature(name)}
          </Text>
        </View>
        {files.length > 1 ? (
          <Pressable onPress={() => setExpandedAll((e) => !e)}>
            <Text style={{ color: theme.colors.accent, fontSize: 12 }}>
              {expandedAll ? tr("Show primary example") : tr("Show all {n} examples", { n: files.length })}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {shownFiles.map((file) => (
        <GalleryExampleCard
          key={file}
          file={file}
          theme={theme}
          compact={compact}
          platform={platform}
          playAudio={playAudio}
          send={send}
        />
      ))}
    </View>
  );
}

function GalleryExampleCard({
  file,
  theme,
  compact,
  platform,
  playAudio,
  send,
}: {
  file: string;
  theme: PluginTheme;
  compact: boolean;
  platform: "ios" | "android" | "web";
  playAudio: UiRuntime["playAudio"];
  send(text: string): Promise<void>;
}) {
  const getSpec = useRpc(galleryGetRpc);
  const [source, setSource] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void getSpec({ name: file, locale: getLocale() }).then((res) => {
      if (live) setSource(res.source);
    });
    return () => {
      live = false;
    };
  }, [file, getSpec]);

  if (source === null) {
    return (
      <View
        style={{
          padding: 12,
          borderRadius: 10,
          backgroundColor: theme.colors.surface1,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.colors.border,
        }}
      >
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{tr("Loading {name}…", { name: file })}</Text>
      </View>
    );
  }

  return (
    <SpecBlockView
      code={source}
      complete={true}
      stateKey={`paseo.genui.gallery:${file}`}
      scope="gallery"
      send={send}
      openFile={null}
      playAudio={playAudio}
      theme={theme}
      compact={compact}
      platform={platform}
      footerLabel={`gallery/${file}`}
    />
  );
}
