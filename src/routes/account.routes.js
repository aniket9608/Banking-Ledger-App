
const express=require("express")
const authMiddleware=require("../middleware/auth.middleware")
const accountController=require("../controllers/account.controller")

const router=express.Router()

//post method :/api/accounts/
//protected route

router.post("/",authMiddleware.authMiddleware,accountController.createAccountController) //for middleware and create account


module.exports=router