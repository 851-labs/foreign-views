use std::{env, fs, path::PathBuf};
use tauri::{
    webview::{NewWindowResponse, PageLoadEvent},
    ActivationPolicy, Manager, TitleBarStyle, WebviewUrl, WebviewWindowBuilder,
};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let offscreen = env::var("FOREIGN_VIEWS_OFFSCREEN").as_deref() == Ok("1");
    let probe = if offscreen {
        let path = PathBuf::from(env::var("FV_VERIFY_WEB")?);
        if !path.is_absolute() {
            return Err("FV_VERIFY_WEB must be an absolute path".into());
        }
        Some(fs::read_to_string(path)?)
    } else {
        if env::var_os("FV_VERIFY_WEB").is_some() {
            return Err("FV_VERIFY_WEB requires FOREIGN_VIEWS_OFFSCREEN=1".into());
        }
        None
    };

    let mut app = tauri::Builder::default()
        .activate_ignoring_other_apps(!offscreen)
        .setup(move |app| {
            let label = if offscreen { "probe" } else { "main" };
            let mut window = WebviewWindowBuilder::new(app, label, WebviewUrl::default())
                .title("Pulse")
                .title_bar_style(TitleBarStyle::Overlay)
                .hidden_title(true)
                .inner_size(826.0, 446.0)
                .min_inner_size(710.0, 432.0)
                .visible(!offscreen)
                .focused(!offscreen)
                .focusable(!offscreen)
                .disable_drag_drop_handler()
                .on_navigation(|url| url.scheme() == "tauri" && url.host_str() == Some("localhost"))
                .on_new_window(|_, _| NewWindowResponse::Deny);
            if let Some(script) = probe {
                // Evaluate from the host. The probe page has no IPC capabilities.
                window = window.on_page_load(move |view, page| {
                    if let PageLoadEvent::Finished = page.event() {
                        let handle = view.app_handle().clone();
                        if view.is_visible().unwrap_or(true) || view.is_focused().unwrap_or(true) {
                            eprintln!("Pulse probe unexpectedly visible or focused");
                            return handle.exit(1);
                        }
                        let result = view.eval_with_callback(&script, move |json| {
                            if json == r#""pulse-ok""# {
                                println!("pulse-ok");
                                handle.exit(0);
                            } else {
                                eprintln!("Pulse verification failed: {json}");
                                handle.exit(1);
                            }
                        });
                        if let Err(error) = result {
                            eprintln!("Could not run Pulse verification: {error}");
                            view.app_handle().exit(1);
                        }
                    }
                });
            }
            window.build()?;
            Ok(())
        })
        .build(tauri::generate_context!())?;

    // Set Tao's launch policy before the event loop and window setup run.
    if offscreen {
        app.set_activation_policy(ActivationPolicy::Accessory);
    }
    app.run(|_, _| {});
    Ok(())
}
