import { fromNodeHandler } from 'h3'
import app from '../../index.js'

export default fromNodeHandler(app)