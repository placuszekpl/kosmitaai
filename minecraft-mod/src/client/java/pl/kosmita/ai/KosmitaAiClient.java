package pl.kosmita.ai;

import com.mojang.brigadier.arguments.StringArgumentType;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandRegistrationCallback;
import net.fabricmc.fabric.api.client.command.v2.ClientCommands;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;

public final class KosmitaAiClient implements ClientModInitializer {
    @Override
    public void onInitializeClient() {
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
