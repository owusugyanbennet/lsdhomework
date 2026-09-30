import { fromNodeHandler } from 'h3'
import app from '../../server/index.js'

export default fromNodeHandler(app)