# Startup and recovery

Show one state at a time. Do not advance the clock while initializing.

```text
+------------------------------------------------------+
| Preparing WebGPU and maple materials…                |
+------------------------------------------------------+
```

If the browser cannot supply a WebGPU device, show an explanation before creating the tree.

```text
+------------------------------------------------------+
| WebGPU is required                                   |
| Open this page in a browser with WebGPU enabled.     |
| [Retry]                                              |
+------------------------------------------------------+
```

If the device is lost, discard pending results. Restart creates a new run with the current settings.

```text
+------------------------------------------------------+
| GPU connection lost                                  |
| Restart the tree to continue.                        |
| [Restart]                                            |
+------------------------------------------------------+
```

For a capacity limit keep the last valid scene visible.

```text
+------------------------------------------------------+
| Growth limit reached                                 |
| Orbit the current tree or reset to grow another.     |
| [Reset]                                              |
+------------------------------------------------------+
```
