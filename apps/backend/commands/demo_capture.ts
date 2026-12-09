import type { CommandOptions } from '@adonisjs/core/types/ace'
import { inject } from '@adonisjs/core'
import OperatorCommand from '#commands/_operator_command'
import { DisposableDemoService } from '#services/disposable_demo_service'
import { DemoCaptureService } from '#services/demo_capture_service'

export default class DemoCapture extends OperatorCommand {
  static commandName = 'demo:capture'
  static description = 'Add more than a page of rows to every list of the seeded disposable demo'
  static options: CommandOptions = { startApp: true }

  @inject()
  async run(disposableDemo: DisposableDemoService, demoCapture: DemoCaptureService) {
    disposableDemo.assertDisposableDemoDatabase(this.app)
    await demoCapture.addCaptureDataset(this.app)
  }

  protected buildFailureMessage(error: unknown) {
    return error instanceof Error ? error.message : 'Demo capture failed'
  }
}
