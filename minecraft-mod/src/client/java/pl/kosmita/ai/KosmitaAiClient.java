package pl.kosmita.ai;

import com.mojang.blaze3d.platform.InputConstants;
import com.mojang.brigadier.arguments.StringArgumentType;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandRegistrationCallback;
import net.fabricmc.fabric.api.client.command.v2.ClientCommands;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keymapping.v1.KeyMappingHelper;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;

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
