import { Text, VStack } from "@expo/ui/swift-ui";
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  padding,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

export type StreakWidgetProps = {
  streak: number;
};

/**
 * Small home-screen streak widget.
 *
 * Must stay pure: no hooks, no module-scope imports used inside the body,
 * no async. All constants live inside the function (widget runtime isolation).
 */
const StreakWidgetView = (
  props: StreakWidgetProps,
  _environment: WidgetEnvironment
) => {
  "widget";

  const background = "#0B1A2C";
  const amber = "#EF9F27";
  const secondary = "#8AA4BE";
  const streak = typeof props.streak === "number" ? props.streak : 0;

  return (
    <VStack
      alignment="center"
      spacing={2}
      modifiers={[
        containerBackground(background, "widget"),
        frame({ maxWidth: Infinity, maxHeight: Infinity }),
        padding({ all: 12 }),
        widgetURL("worldly://go"),
      ]}
    >
      <Text
        modifiers={[
          font({ weight: "bold", size: 44 }),
          foregroundStyle(amber),
        ]}
      >
        {String(streak)}
      </Text>
      <Text
        modifiers={[
          font({ weight: "medium", size: 13 }),
          foregroundStyle(secondary),
        ]}
      >
        day streak
      </Text>
    </VStack>
  );
};

const StreakWidget = createWidget<StreakWidgetProps>("StreakWidget", StreakWidgetView, {
  streak: 0,
});

export default StreakWidget;
