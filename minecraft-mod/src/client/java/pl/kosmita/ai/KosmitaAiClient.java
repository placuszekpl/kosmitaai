package pl.kosmita.ai;

import com.mojang.blaze3d.platform.InputConstants;
import com.mojang.brigadier.arguments.StringArgumentType;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandRegistrationCallback;
import net.fabricmc.fabric.api.client.command.v2.ClientCommands;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keymapping.v1.KeyMappingHelper;
import net.fabricmc.fabric.api.client.screen.v1.ScreenEvents;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.screens.DisconnectedScreen;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.network.chat.Style;
import net.minecraft.network.chat.TextColor;

public final class KosmitaAiClient implements ClientModInitializer {
    private static final KeyMapping.Category CATEGORY = KeyMapping.Category.register(
        Identifier.fromNamespaceAndPath("kosmitaai", "main")
    );

    private static final KeyMapping OPEN_MENU = KeyMappingHelper.registerKeyMapping(
        new KeyMapping("key.kosmitaai.open_menu", InputConstants.Type.KEYSYM,
            InputConstants.KEY_K, CATEGORY)
    );

    @Override
    public void onInitializeClient() {
        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            while (OPEN_MENU.consumeClick()) {
                if (client.player != null) {
                    client.setScreenAndShow(new KosmitaScreen());
                }
            }
        });

        // Mały skrót KosmitaAI na ekranie głównym, pauzy i rozłączenia.
        ScreenEvents.AFTER_INIT.register((client, screen, scaledWidth, scaledHeight) -> {
            if (screen instanceof TitleScreen
                || screen instanceof PauseScreen
                || screen instanceof DisconnectedScreen) {
                int buttonSize = 24;
                int margin = 8;
                Component logo = Component.literal("K")
                    .setStyle(Style.EMPTY.withColor(TextColor.fromRgb(0xC5A5FF)));
                Button shortcut = Button.builder(logo, button -> {
                    client.setScreen(new KosmitaScreen());
                }).bounds(screen.width - buttonSize - margin, margin, buttonSize, buttonSize).build();
                screen.addRenderableWidget(shortcut);
            }
        });

        ClientCommandRegistrationCallback.EVENT.register((dispatcher, buildContext) ->
            dispatcher.register(ClientCommands.literal("kosmita")
                .executes(context -> {
                    Minecraft.getInstance().setScreenAndShow(new KosmitaScreen());
                    return 1;
                })
                .then(ClientCommands.argument("wiadomosc", StringArgumentType.greedyString())
                    .executes(context -> {
                        String prompt = StringArgumentType.getString(context, "wiadomosc");
                        Minecraft client = Minecraft.getInstance();
                        context.getSource().sendFeedback(Component.literal("KosmitaAI: Wysyłam wiadomość..."));
                        KosmitaApi.ask(prompt, answer -> client.execute(() -> {
                            if (client.gui != null && client.gui.hud != null) {
                                client.gui.hud.getChat().addClientSystemMessage(
                                    Component.literal("KosmitaAI » " + answer));
                            }
                        }));
                        return 1;
                    }))
            )
        );
    }
}
